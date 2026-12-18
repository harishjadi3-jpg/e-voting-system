import { Router } from 'express';
import * as c from '../controllers/registrationController.js';
import { uploadImport, uploadPhotos, uploadOnePhoto } from '../utils/upload.js';
import { validate, validateParams } from '../utils/validate.js';

// Mounted at /api/admin behind protect + requireAdmin
const r = Router();
r.post('/students/import', uploadImport, c.importStudents);
r.post('/students/photos', uploadPhotos, c.uploadPhotosBulk);
r.get('/students', c.listStudents);
r.post('/students', validate(c.createStudentSchema), c.createStudent);
r.patch('/students/:id/status', validateParams('id'), validate(c.setStudentStatusSchema), c.setStudentStatus);
r.get('/students/:id/photo', validateParams('id'), c.getStudentPhoto);
r.put('/students/:id/photo', validateParams('id'), uploadOnePhoto, c.putStudentPhoto);
r.get('/elections/:id/voters', validateParams('id'), c.listVoters);
r.post('/elections/:id/voters', validateParams('id'), validate(c.assignVotersSchema), c.assignVoters);
r.delete('/elections/:id/voters/:voterId', validateParams('id', 'voterId'), c.removeVoter);
export default r;
