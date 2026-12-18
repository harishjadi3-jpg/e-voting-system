import { Router } from 'express';
import * as c from '../controllers/webauthnController.js';
import { protect, requireVoterRole } from '../middleware/authMiddleware.js';
import { webauthnLimiter } from '../middleware/rateLimiter.js';
import { validate } from '../utils/validate.js';

const r = Router();
r.use(protect, requireVoterRole, webauthnLimiter);
r.get('/credentials', c.credentialsStatus);
r.post('/register/options', c.registerOptions);
r.post('/register/verify', validate(c.registerVerifySchema), c.registerVerify);
r.post('/authenticate/options', validate(c.authOptionsSchema), c.authenticateOptions);
r.post('/authenticate/verify', validate(c.authVerifySchema), c.authenticateVerify);
export default r;
