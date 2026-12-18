import { Router } from 'express';
import { verify, faceVerifySchema } from '../controllers/faceController.js';
import { protect, requireVoterRole } from '../middleware/authMiddleware.js';
import { faceLimiter } from '../middleware/rateLimiter.js';
import { validate } from '../utils/validate.js';

const r = Router();
r.post('/verify', protect, requireVoterRole, validate(faceVerifySchema), faceLimiter, verify);
export default r;
