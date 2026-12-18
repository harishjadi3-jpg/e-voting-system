import { Election, ELECTION_TYPES } from '../models/Election.js';
import { Candidate } from '../models/Candidate.js';
import { ElectionVoter } from '../models/ElectionVoter.js';
import { HttpError } from '../utils/HttpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { getEligibility } from '../services/votingService.js';

const userView = (e, now, extra = {}) => {
  const v = e.view(now);
  delete v.createdBy;
  return { ...v, ...extra };
};

async function loadVisible(req) {
  const e = await Election.findOne({ _id: req.params.id, collegeKey: req.user.collegeKey });
  if (!e || (req.user.role !== 'admin' && e.status !== 'published')) throw new HttpError(404, 'Election not found', 'NOT_FOUND');
  return e;
}

export const listElections = asyncHandler(async (req, res) => {
  const now = new Date();
  if (req.user.role === 'super_admin') {
    return res.json({ success: true, serverTime: now.toISOString(), electionTypes: ELECTION_TYPES, elections: [] });
  }
  const elections = await Election.find({ status: 'published', collegeKey: req.user.collegeKey }).sort({ startTime: 1 });
  let myMap = new Map();
  if (req.user.role === 'user') {
    const evs = await ElectionVoter.find({ voterId: req.user._id, electionId: { $in: elections.map((e) => e._id) } }).lean();
    myMap = new Map(evs.map((ev) => [String(ev.electionId), ev]));
  }
  res.json({
    success: true,
    serverTime: now.toISOString(),
    collegeName: req.user.collegeName,
    electionTypes: ELECTION_TYPES,
    elections: elections.map((e) => {
      const ev = myMap.get(String(e._id));
      return userView(e, now, { assigned: !!ev, hasVoted: !!ev?.hasVoted });
    }),
  });
});

export const getElection = asyncHandler(async (req, res) => {
  const now = new Date();
  const e = await loadVisible(req);
  res.json({ success: true, serverTime: now.toISOString(), election: userView(e, now) });
});

export const getCandidates = asyncHandler(async (req, res) => {
  const e = await loadVisible(req);
  const candidates = await Candidate.find({ electionId: e._id, nominationStatus: 'approved' }).populate('userId', 'name department year section');
  res.json({
    success: true,
    candidates: candidates
      .map((c) => ({
        _id: c._id,
        name: c.userId?.name,
        department: c.userId?.department,
        year: c.userId?.year,
        section: c.userId?.section,
        manifesto: c.manifesto,
        bio: c.bio,
        hasPhoto: !!c.profileImage?.contentType,
        photoUrl: c.profileImage?.contentType ? `/elections/${e._id}/candidates/${c._id}/photo` : null,
      }))
      .sort((a, b) => (a.name || '').localeCompare(b.name || '')),
  });
});

export const getCandidatePhoto = asyncHandler(async (req, res) => {
  const e = await loadVisible(req);
  const c = await Candidate.findOne({ _id: req.params.candidateId, electionId: e._id, nominationStatus: 'approved' }).select('+profileImage.data');
  if (!c?.profileImage?.data) throw new HttpError(404, 'Photo not found', 'NOT_FOUND');
  res.set({ 'Content-Type': c.profileImage.contentType, 'Cache-Control': 'private, max-age=300', 'X-Content-Type-Options': 'nosniff' });
  res.send(c.profileImage.data);
});

export const getEligibilityHandler = asyncHandler(async (req, res) => {
  const e = await loadVisible(req);
  res.json({ success: true, eligibility: await getEligibility(req.user, e) });
});
