import { z } from 'zod';
import { Candidate } from '../models/Candidate.js';
import { Election } from '../models/Election.js';
import { User } from '../models/User.js';
import { HttpError } from '../utils/HttpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { audit } from '../utils/audit.js';
import { objectId } from '../utils/validate.js';
import { toImage } from '../utils/upload.js';
import { getPhase } from '../utils/electionTime.js';

export const createCandidateSchema = z.object({
  userId: objectId,
  manifesto: z.string().trim().max(3000).optional().default(''),
  bio: z.string().trim().max(500).optional().default(''),
  nominationStatus: z.enum(['pending', 'approved', 'rejected']).optional(),
});
export const updateCandidateSchema = z.object({
  manifesto: z.string().trim().max(3000).optional(),
  bio: z.string().trim().max(500).optional(),
  nominationStatus: z.enum(['pending', 'approved', 'rejected']).optional(),
});

async function ownedElection(id, collegeKey) {
  const e = await Election.findOne({ _id: id, collegeKey });
  if (!e) throw new HttpError(404, 'Election not found', 'NOT_FOUND');
  return e;
}

async function editableElection(id, collegeKey) {
  const e = await ownedElection(id, collegeKey);
  const phase = getPhase(e);
  if (phase === 'cancelled' || phase === 'active' || phase === 'completed')
    throw new HttpError(409, 'Candidates can only be changed before voting starts', 'ELECTION_LOCKED');
  return e;
}

export const adminListCandidates = asyncHandler(async (req, res) => {
  await ownedElection(req.params.id, req.user.collegeKey);
  const items = await Candidate.find({ electionId: req.params.id }).populate('userId', 'name email collegeId department year section role');
  res.json({ success: true, candidates: items.map((c) => ({ ...c.toJSON(), user: c.userId, userId: c.userId?._id })) });
});

export const createCandidate = asyncHandler(async (req, res) => {
  const e = await editableElection(req.params.id, req.user.collegeKey);
  const user = await User.findOne({ _id: req.body.userId, collegeKey: req.user.collegeKey });
  if (!user || !user.isActive) throw new HttpError(404, 'User not found in your college or inactive', 'USER_NOT_FOUND');
  const cand = await Candidate.create({
    electionId: e._id,
    userId: user._id,
    manifesto: req.body.manifesto,
    bio: req.body.bio,
    nominationStatus: req.body.nominationStatus || 'approved',
    ...(req.file ? { profileImage: toImage(req.file) } : {}),
  });
  await audit(req, 'CANDIDATE_CREATED', { targetType: 'Candidate', targetId: String(cand._id), metadata: { electionId: String(e._id), userId: String(user._id) } });
  res.status(201).json({ success: true, candidate: cand.toJSON() });
});

export const updateCandidate = asyncHandler(async (req, res) => {
  await editableElection(req.params.id, req.user.collegeKey);
  const cand = await Candidate.findOne({ _id: req.params.candidateId, electionId: req.params.id });
  if (!cand) throw new HttpError(404, 'Candidate not found', 'NOT_FOUND');
  const before = cand.nominationStatus;
  Object.assign(cand, req.body);
  if (req.file) cand.profileImage = toImage(req.file);
  await cand.save();
  const changed = req.body.nominationStatus && req.body.nominationStatus !== before;
  const action = changed ? (cand.nominationStatus === 'approved' ? 'CANDIDATE_APPROVED' : cand.nominationStatus === 'rejected' ? 'CANDIDATE_REJECTED' : 'CANDIDATE_UPDATED') : 'CANDIDATE_UPDATED';
  await audit(req, action, { targetType: 'Candidate', targetId: String(cand._id), metadata: { electionId: req.params.id, nominationStatus: cand.nominationStatus } });
  res.json({ success: true, candidate: cand.toJSON() });
});

export const deleteCandidate = asyncHandler(async (req, res) => {
  await editableElection(req.params.id, req.user.collegeKey);
  const r = await Candidate.deleteOne({ _id: req.params.candidateId, electionId: req.params.id });
  if (!r.deletedCount) throw new HttpError(404, 'Candidate not found', 'NOT_FOUND');
  await audit(req, 'CANDIDATE_DELETED', { targetType: 'Candidate', targetId: req.params.candidateId, metadata: { electionId: req.params.id } });
  res.json({ success: true });
});
