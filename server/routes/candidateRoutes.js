import { Router } from 'express';
import * as c from '../controllers/candidateController.js';
import { uploadOnePhoto } from '../utils/upload.js';
import { validate, validateParams } from '../utils/validate.js';

// Mounted at /api/admin behind protect + requireAdmin
const r = Router();
r.get('/elections/:id/candidates', validateParams('id'), c.adminListCandidates);
r.post('/elections/:id/candidates', validateParams('id'), uploadOnePhoto, validate(c.createCandidateSchema), c.createCandidate);
r.put('/elections/:id/candidates/:candidateId', validateParams('id', 'candidateId'), uploadOnePhoto, validate(c.updateCandidateSchema), c.updateCandidate);
r.delete('/elections/:id/candidates/:candidateId', validateParams('id', 'candidateId'), c.deleteCandidate);
export default r;
