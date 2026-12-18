import api from './api.js';

export const listElections = () => api.get('/elections').then((r) => r.data);
export const getElection = (id) => api.get(`/elections/${id}`).then((r) => r.data);
export const getCandidates = (id) => api.get(`/elections/${id}/candidates`).then((r) => r.data.candidates);
export const getEligibility = (id) => api.get(`/elections/${id}/eligibility`).then((r) => r.data.eligibility);
export const getResults = (id) => api.get(`/results/${id}`).then((r) => r.data);
// Photos need the Authorization header, so they are fetched as blobs (see AuthedImage)
export const fetchBlob = (path) => api.get(path, { responseType: 'blob' }).then((r) => URL.createObjectURL(r.data));
