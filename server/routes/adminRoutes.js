import { Router } from 'express';
import * as c from '../controllers/adminController.js';
import { validate, validateParams } from '../utils/validate.js';

// Mounted at /api/admin behind protect + requireAdmin
const r = Router();
r.get('/dashboard', c.dashboard);
r.get('/audit-logs', c.auditLogs);
r.get('/elections', c.listElections);
r.post('/elections', validate(c.createElectionSchema), c.createElection);
r.get('/elections/:id', validateParams('id'), c.getElection);
r.put('/elections/:id', validateParams('id'), validate(c.updateElectionSchema), c.updateElection);
r.post('/elections/:id/publish', validateParams('id'), c.publishElection);
r.post('/elections/:id/cancel', validateParams('id'), c.cancelElection);
r.post('/elections/:id/results/publish', validateParams('id'), c.publishResults);
r.get('/elections/:id/statistics', validateParams('id'), c.statistics);
export default r;
