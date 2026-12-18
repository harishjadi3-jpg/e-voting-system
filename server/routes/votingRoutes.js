import { Router } from 'express';
import * as c from '../controllers/votingController.js';
import { protect, requireVoterRole } from '../middleware/authMiddleware.js';
import { requireVotingToken } from '../middleware/votingAuth.js';
import { votingLimiter } from '../middleware/rateLimiter.js';
import { validate, validateParams } from '../utils/validate.js';

const r = Router();
r.use(protect, requireVoterRole, votingLimiter);
r.post('/authorize', validate(c.authorizeSchema), c.authorize);
r.post('/submit', validate(c.submitSchema), requireVotingToken, c.submit);
r.get('/status/:electionId', validateParams('electionId'), c.status);
export default r;
