import crypto from 'crypto';
import jwt from 'jsonwebtoken';
import mongoose from 'mongoose';
import { z } from 'zod';
import { env } from '../config/env.js';
import { Candidate } from '../models/Candidate.js';
import { Election } from '../models/Election.js';
import { ElectionVoter } from '../models/ElectionVoter.js';
import { Vote } from '../models/Vote.js';
import { VotingSession } from '../models/VotingSession.js';
import { HttpError } from '../utils/HttpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { audit } from '../utils/audit.js';
import { objectId } from '../utils/validate.js';
import { getPhase } from '../utils/electionTime.js';
import { assertCanVote, getEligibility } from '../services/votingService.js';
import { encryptBallot } from '../services/ballotEncryptionService.js';

const FRESH_MS = 10 * 60 * 1000;
export const authorizeSchema = z.object({ electionId: objectId }).strict();
export const submitSchema = z.object({ electionId: objectId, candidateId: objectId }).strict();

export const authorize = asyncHandler(async (req, res) => {
  const { electionId } = req.body;
  await assertCanVote(req.user, electionId);
  const now = new Date();
  const jti = crypto.randomUUID();
  const ttl = env.VOTING_TOKEN_TTL_SECONDS;
  const filter = { userId: req.user._id, electionId, used: false, webauthnVerifiedAt: { $gte: new Date(now - FRESH_MS) } };
  if (env.FACE_REQUIRED) filter.faceVerifiedAt = { $gte: new Date(now - FRESH_MS) };
  const session = await VotingSession.findOneAndUpdate(
    filter,
    { $set: { jti, expiresAt: new Date(now.getTime() + (ttl + 60) * 1000) }, $unset: { faceVerifiedAt: 1, webauthnVerifiedAt: 1 } }
  );
  if (!session)
    throw new HttpError(403, env.FACE_REQUIRED ? 'Face and device verification are both required' : 'Device verification is required', 'VERIFICATION_REQUIRED');

  const votingToken = jwt.sign({ eid: String(electionId), jti }, env.JWT_SECRET, {
    subject: String(req.user._id), audience: 'voting-authorization', issuer: 'secure-voting', expiresIn: ttl, algorithm: 'HS256',
  });
  await audit(req, 'VOTING_AUTHORIZED', { targetType: 'Election', targetId: electionId });
  res.json({ success: true, votingToken, expiresInSeconds: ttl });
});

export const submit = asyncHandler(async (req, res) => {
  const { electionId, candidateId } = req.body;
  const { jti } = req.votingAuth;
  await assertCanVote(req.user, electionId);

  const candidate = await Candidate.findOne({ _id: candidateId, electionId, nominationStatus: 'approved' }).select('_id').lean();
  if (!candidate) throw new HttpError(400, 'Invalid candidate for this election', 'INVALID_CANDIDATE');

  const encryptedBallot = encryptBallot({ candidateId: String(candidate._id) }, electionId);
  const dbSession = await mongoose.startSession();
  try {
    await dbSession.withTransaction(async () => {
      const fresh = await Election.findOne({ _id: electionId, collegeKey: req.user.collegeKey }).session(dbSession);
      if (!fresh || fresh.status !== 'published' || getPhase(fresh) !== 'active')
        throw new HttpError(403, 'Voting is not open for this election', 'VOTING_CLOSED');
      const tok = await VotingSession.findOneAndUpdate(
        { userId: req.user._id, electionId, jti, used: false, expiresAt: { $gt: new Date() } },
        { $set: { used: true } }, { session: dbSession }
      );
      if (!tok) throw new HttpError(401, 'Voting authorization already used or expired', 'VOTING_AUTH_INVALID');
      const ev = await ElectionVoter.findOneAndUpdate(
        { electionId, voterId: req.user._id, hasVoted: false },
        { $set: { hasVoted: true, votedAt: new Date() } }, { session: dbSession }
      );
      if (!ev) throw new HttpError(409, 'You have already voted or are not eligible', 'ALREADY_VOTED');
      await Vote.create([{ electionId, encryptedBallot }], { session: dbSession });
    }, { readConcern: { level: 'snapshot' }, writeConcern: { w: 'majority' } });
  } finally {
    await dbSession.endSession();
  }
  await audit(req, 'VOTE_COMPLETED', { targetType: 'Election', targetId: electionId });
  res.status(201).json({ success: true, message: 'Your vote has been recorded.', electionId });
});

export const status = asyncHandler(async (req, res) => {
  const election = await Election.findOne({ _id: req.params.electionId, collegeKey: req.user.collegeKey });
  if (!election || election.status !== 'published') throw new HttpError(404, 'Election not found', 'NOT_FOUND');
  const e = await getEligibility(req.user, election);
  res.json({ success: true, status: { phase: e.phase, assigned: e.assigned, hasVoted: e.hasVoted, canVote: e.canVote, serverTime: e.serverTime } });
});
