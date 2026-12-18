import { Router } from 'express';
import {
  register, login, logout, me, submitAdminRequest, listColleges,
  registerSchema, loginSchema, adminRequestSchema,
} from '../controllers/authController.js';
import { protect } from '../middleware/authMiddleware.js';
import { authLimiter } from '../middleware/rateLimiter.js';
import { validate } from '../utils/validate.js';

const r = Router();
r.get('/colleges', listColleges);
r.post('/admin-requests', authLimiter, validate(adminRequestSchema), submitAdminRequest);
r.post('/register', authLimiter, validate(registerSchema), register);
r.post('/login', authLimiter, validate(loginSchema), login);
r.post('/logout', protect, logout);
r.get('/me', protect, me);
export default r;
