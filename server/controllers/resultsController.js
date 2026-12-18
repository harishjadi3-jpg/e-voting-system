import { Election } from '../models/Election.js';
import { HttpError } from '../utils/HttpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { audit } from '../utils/audit.js';
import { getPhase } from '../utils/electionTime.js';
import { countElection } from '../services/resultCountingService.js';

export const getResults = asyncHandler(async (req, res) => {
  const e = await Election.findOne({ _id: req.params.electionId, collegeKey: req.user.collegeKey });
  if (!e || e.status !== 'published') throw new HttpError(404, 'Election not found', 'NOT_FOUND');
  if (getPhase(e) !== 'completed') throw new HttpError(403, 'Results are not available until the election ends', 'RESULTS_NOT_AVAILABLE');
  if (!e.resultsPublished && req.user.role !== 'admin') throw new HttpError(403, 'Results have not been published yet', 'RESULTS_NOT_PUBLISHED');

  const counted = await countElection(e);
  if (req.user.role === 'admin') await audit(req, 'RESULTS_VIEWED', { targetType: 'Election', targetId: String(e._id) });
  res.json({
    success: true,
    election: { _id: e._id, title: e.title, electionType: e.electionType, position: e.position, collegeName: e.collegeName, endTime: e.endTime, resultsPublished: e.resultsPublished },
    published: e.resultsPublished,
    ...counted,
  });
});
