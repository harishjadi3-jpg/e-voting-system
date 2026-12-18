import { z } from 'zod';
import { Election, ELECTION_TYPES } from '../models/Election.js';
import { Candidate } from '../models/Candidate.js';
import { ElectionVoter } from '../models/ElectionVoter.js';
import { User } from '../models/User.js';
import { AuditLog } from '../models/AuditLog.js';
import { HttpError } from '../utils/HttpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { audit } from '../utils/audit.js';
import { getPhase } from '../utils/electionTime.js';

const base = z.object({
  title: z.string().trim().min(3).max(150),
  electionType: z.string().trim().min(2).max(80).optional().default('Student Council'),
  position: z.string().trim().min(2).max(100),
  description: z.string().trim().max(2000).optional().default(''),
  collegeName: z.string().trim().min(2).max(150).optional(),
  registrationDeadline: z.coerce.date(),
  startTime: z.coerce.date(),
  endTime: z.coerce.date(),
  eligibilityCriteria: z.object({
    departments: z.array(z.string().trim().min(1).max(80)).max(30).optional().default([]),
    years: z.array(z.string().trim().min(1).max(20)).max(10).optional().default([]),
    notes: z.string().trim().max(500).optional().default(''),
  }).strict().optional(),
}).strict();
export const createElectionSchema = base;
export const updateElectionSchema = base.partial();

async function counts(electionIds) {
  const rows = await ElectionVoter.aggregate([
    { $match: { electionId: { $in: electionIds } } },
    { $group: { _id: '$electionId', eligible: { $sum: 1 }, voted: { $sum: { $cond: ['$hasVoted', 1, 0] } } } },
  ]);
  return new Map(rows.map((r) => [String(r._id), r]));
}
const withCounts = (e, map, now) => {
  const c = map.get(String(e._id)) || { eligible: 0, voted: 0 };
  return { ...e.view(now), eligibleVoters: c.eligible, votedCount: c.voted };
};

export const dashboard = asyncHandler(async (req, res) => {
  const now = new Date();
  const collegeKey = req.user.collegeKey;
  const elections = await Election.find({ collegeKey }).sort({ startTime: -1 });
  const electionIds = elections.map((e) => e._id);
  const [students, candidates, eligibleVoters, votedTotal] = await Promise.all([
    User.countDocuments({ role: 'user', collegeKey }),
    Candidate.countDocuments({ electionId: { $in: electionIds }, nominationStatus: 'approved' }),
    ElectionVoter.countDocuments({ electionId: { $in: electionIds } }),
    ElectionVoter.countDocuments({ electionId: { $in: electionIds }, hasVoted: true }),
  ]);
  const map = await counts(electionIds);
  const list = elections.map((e) => withCounts(e, map, now));
  res.json({
    success: true,
    serverTime: now.toISOString(),
    collegeName: req.user.collegeName,
    electionTypes: ELECTION_TYPES,
    totals: {
      students,
      elections: list.length,
      active: list.filter((e) => e.phase === 'active').length,
      upcoming: list.filter((e) => e.phase === 'upcoming').length,
      completed: list.filter((e) => e.phase === 'completed').length,
      drafts: list.filter((e) => e.phase === 'draft').length,
      cancelled: list.filter((e) => e.phase === 'cancelled').length,
      candidates,
      eligibleVoters,
      votesCast: votedTotal,
      overallTurnoutPercent: eligibleVoters ? Math.round((votedTotal / eligibleVoters) * 1000) / 10 : 0,
    },
    elections: list,
  });
});

export const listElections = asyncHandler(async (req, res) => {
  const now = new Date();
  const elections = await Election.find({ collegeKey: req.user.collegeKey }).sort({ startTime: -1 });
  const map = await counts(elections.map((e) => e._id));
  res.json({ success: true, electionTypes: ELECTION_TYPES, elections: elections.map((e) => withCounts(e, map, now)) });
});

export const getElection = asyncHandler(async (req, res) => {
  const e = await Election.findOne({ _id: req.params.id, collegeKey: req.user.collegeKey });
  if (!e) throw new HttpError(404, 'Election not found', 'NOT_FOUND');
  const map = await counts([e._id]);
  res.json({ success: true, election: withCounts(e, map, new Date()) });
});

export const createElection = asyncHandler(async (req, res) => {
  const e = await Election.create({
    ...req.body,
    collegeName: req.user.collegeName,
    collegeKey: req.user.collegeKey,
    createdBy: req.user._id,
    status: 'draft',
  });
  await audit(req, 'ELECTION_CREATED', { targetType: 'Election', targetId: String(e._id), metadata: { title: e.title, electionType: e.electionType } });
  res.status(201).json({ success: true, election: e.view() });
});

export const updateElection = asyncHandler(async (req, res) => {
  const e = await Election.findOne({ _id: req.params.id, collegeKey: req.user.collegeKey });
  if (!e) throw new HttpError(404, 'Election not found', 'NOT_FOUND');
  const phase = getPhase(e);
  if (!['draft', 'upcoming'].includes(phase)) throw new HttpError(409, 'Only draft or not-yet-started elections can be edited', 'ELECTION_LOCKED');
  const { collegeName: _ignored, ...rest } = req.body;
  e.set({ ...rest, collegeName: req.user.collegeName, collegeKey: req.user.collegeKey });
  await e.save();
  await audit(req, 'ELECTION_UPDATED', { targetType: 'Election', targetId: String(e._id), metadata: { fields: Object.keys(rest) } });
  res.json({ success: true, election: e.view() });
});

export const publishElection = asyncHandler(async (req, res) => {
  const e = await Election.findOne({ _id: req.params.id, collegeKey: req.user.collegeKey });
  if (!e) throw new HttpError(404, 'Election not found', 'NOT_FOUND');
  if (e.status !== 'draft') throw new HttpError(409, 'Only draft elections can be published', 'INVALID_STATE');
  if (e.endTime <= new Date()) throw new HttpError(409, 'End time is already in the past', 'INVALID_WINDOW');
  const [cands, voters] = await Promise.all([
    Candidate.countDocuments({ electionId: e._id, nominationStatus: 'approved' }),
    ElectionVoter.countDocuments({ electionId: e._id }),
  ]);
  if (cands < 2) throw new HttpError(409, 'At least 2 approved candidates are required to publish', 'NOT_READY');
  if (voters < 1) throw new HttpError(409, 'Assign at least 1 eligible voter before publishing', 'NOT_READY');
  e.status = 'published';
  await e.save();
  await audit(req, 'ELECTION_PUBLISHED', { targetType: 'Election', targetId: String(e._id) });
  res.json({ success: true, election: e.view() });
});

export const cancelElection = asyncHandler(async (req, res) => {
  const e = await Election.findOne({ _id: req.params.id, collegeKey: req.user.collegeKey });
  if (!e) throw new HttpError(404, 'Election not found', 'NOT_FOUND');
  const phase = getPhase(e);
  if (phase === 'cancelled' || phase === 'completed') throw new HttpError(409, 'Election cannot be cancelled in its current state', 'INVALID_STATE');
  e.status = 'cancelled';
  await e.save();
  await audit(req, 'ELECTION_CANCELLED', { targetType: 'Election', targetId: String(e._id) });
  res.json({ success: true, election: e.view() });
});

export const publishResults = asyncHandler(async (req, res) => {
  const e = await Election.findOne({ _id: req.params.id, collegeKey: req.user.collegeKey });
  if (!e) throw new HttpError(404, 'Election not found', 'NOT_FOUND');
  if (getPhase(e) !== 'completed') throw new HttpError(409, 'Results can only be published after the election has ended', 'ELECTION_NOT_ENDED');
  e.resultsPublished = true;
  e.resultsPublishedAt = new Date();
  await e.save();
  await audit(req, 'RESULTS_PUBLISHED', { targetType: 'Election', targetId: String(e._id) });
  res.json({ success: true, election: e.view() });
});

export const statistics = asyncHandler(async (req, res) => {
  const e = await Election.findOne({ _id: req.params.id, collegeKey: req.user.collegeKey });
  if (!e) throw new HttpError(404, 'Election not found', 'NOT_FOUND');
  const [eligible, voted, candidates] = await Promise.all([
    ElectionVoter.countDocuments({ electionId: e._id }),
    ElectionVoter.countDocuments({ electionId: e._id, hasVoted: true }),
    Candidate.countDocuments({ electionId: e._id, nominationStatus: 'approved' }),
  ]);
  res.json({
    success: true,
    statistics: {
      electionId: String(e._id), phase: getPhase(e), eligibleVoters: eligible, voted, notVoted: eligible - voted,
      turnoutPercent: eligible ? Math.round((voted / eligible) * 1000) / 10 : 0, approvedCandidates: candidates,
    },
  });
});

export const auditLogs = asyncHandler(async (req, res) => {
  const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
  const page = Math.max(Number(req.query.page) || 1, 1);
  const filter = { collegeKey: req.user.collegeKey };
  if (req.query.action) filter.action = String(req.query.action).slice(0, 60);
  const [logs, total] = await Promise.all([
    AuditLog.find(filter).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).populate('actorId', 'name email').lean(),
    AuditLog.countDocuments(filter),
  ]);
  const actions = await AuditLog.distinct('action', { collegeKey: req.user.collegeKey });
  res.json({ success: true, logs, total, page, limit, actions: actions.sort() });
});
