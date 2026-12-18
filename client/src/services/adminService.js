import api from './api.js';

const d = (p) => p.then((r) => r.data);
export const dashboard = () => d(api.get('/admin/dashboard'));
export const listElections = () => d(api.get('/admin/elections'));
export const getElection = (id) => d(api.get(`/admin/elections/${id}`));
export const createElection = (body) => d(api.post('/admin/elections', body));
export const updateElection = (id, body) => d(api.put(`/admin/elections/${id}`, body));
export const publishElection = (id) => d(api.post(`/admin/elections/${id}/publish`));
export const cancelElection = (id) => d(api.post(`/admin/elections/${id}/cancel`));
export const publishResults = (id) => d(api.post(`/admin/elections/${id}/results/publish`));
export const statistics = (id) => d(api.get(`/admin/elections/${id}/statistics`));
export const auditLogs = (params) => d(api.get('/admin/audit-logs', { params: { limit: 25, ...params } }));

export const listCandidates = (id) => d(api.get(`/admin/elections/${id}/candidates`));
export const addCandidate = (id, form) => d(api.post(`/admin/elections/${id}/candidates`, form));
export const updateCandidate = (id, cid, body) => d(api.put(`/admin/elections/${id}/candidates/${cid}`, body));
export const deleteCandidate = (id, cid) => d(api.delete(`/admin/elections/${id}/candidates/${cid}`));

export const listVoters = (id, params = {}) => d(api.get(`/admin/elections/${id}/voters`, { params: { page: 1, limit: 50, ...params } }));
export const assignVoters = (id, body) => d(api.post(`/admin/elections/${id}/voters`, body));
export const removeVoter = (id, voterId) => d(api.delete(`/admin/elections/${id}/voters/${voterId}`));

export const listStudents = (params) => d(api.get('/admin/students', { params }));
export const createStudent = (body) => d(api.post('/admin/students', body));
export const setStudentStatus = (id, isActive) => d(api.patch(`/admin/students/${id}/status`, { isActive }));
export const importStudents = (form) => d(api.post('/admin/students/import', form));
export const uploadPhotos = (form) => d(api.post('/admin/students/photos', form));
export const putStudentPhoto = (id, form) => d(api.put(`/admin/students/${id}/photo`, form));

// Super Admin (Main Admin) endpoints
export const superDashboard = () => d(api.get('/super-admin/dashboard'));
export const listAdminRequests = (params) => d(api.get('/super-admin/requests', { params }));
export const reviewAdminRequest = (id, body) => d(api.post(`/super-admin/requests/${id}/review`, body));
export const setCollegeAdminStatus = (id, isActive) => d(api.patch(`/super-admin/admins/${id}/status`, { isActive }));
