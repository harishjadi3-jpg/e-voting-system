import { Router } from 'express';
import * as c from '../controllers/electionController.js';
import { protect } from '../middleware/authMiddleware.js';
import { validateParams } from '../utils/validate.js';

const r = Router();
r.use(protect);
r.get('/', c.listElections);
r.get('/:id', validateParams('id'), c.getElection);
r.get('/:id/candidates', validateParams('id'), c.getCandidates);
r.get('/:id/candidates/:candidateId/photo', validateParams('id', 'candidateId'), c.getCandidatePhoto);
r.get('/:id/eligibility', validateParams('id'), c.getEligibilityHandler);
export default r;
