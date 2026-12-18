import { Router } from 'express';
import { getResults } from '../controllers/resultsController.js';
import { protect } from '../middleware/authMiddleware.js';
import { validateParams } from '../utils/validate.js';

const r = Router();
r.get('/:electionId', protect, validateParams('electionId'), getResults);
export default r;
