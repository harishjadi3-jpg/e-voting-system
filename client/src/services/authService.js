import api, { tokenStore } from './api.js';

export async function login(email, password) {
  const { data } = await api.post('/auth/login', { email, password });
  tokenStore.set(data.token);
  return data.user;
}
export const register = (payload) => api.post('/auth/register', payload).then((r) => r.data);
export const submitAdminRequest = (payload) => api.post('/auth/admin-requests', payload).then((r) => r.data);
export const listColleges = () => api.get('/auth/colleges').then((r) => r.data.colleges);
export async function logout() {
  try { await api.post('/auth/logout'); } catch { /* token may already be invalid */ }
  tokenStore.clear();
}
export const me = () => api.get('/auth/me').then((r) => r.data.user);
