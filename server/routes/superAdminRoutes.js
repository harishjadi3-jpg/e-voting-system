import { Router } from 'express';
import * as c from '../controllers/superAdminController.js';
import { validate, validateParams } from '../utils/validate.js';

// Mounted at /api/super-admin behind protect + requireSuperAdmin
const r = Router();
r.get('/dashboard', c.dashboard);
r.get('/requests', c.listRequests);
r.post('/requests/:id/review', validateParams('id'), validate(c.reviewSchema), c.reviewRequest);
r.patch('/admins/:id/status', validateParams('id'), validate(c.setAdminStatusSchema), c.setAdminStatus);
export default r;
