import axios from 'axios';

const KEY = 'sv_token';
// sessionStorage: cleared when the tab closes. (Trade-off: readable by injected scripts, so keep the CSP/XSS surface small.)
export const tokenStore = {
  get: () => sessionStorage.getItem(KEY),
  set: (t) => sessionStorage.setItem(KEY, t),
  clear: () => sessionStorage.removeItem(KEY),
};

const api = axios.create({ baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api', timeout: 60000 });

api.interceptors.request.use((cfg) => {
  const t = tokenStore.get();
  if (t) cfg.headers.Authorization = `Bearer ${t}`;
  return cfg;
});

let onUnauthorized = null;
export const setUnauthorizedHandler = (fn) => { onUnauthorized = fn; };

api.interceptors.response.use(
  (r) => r,
  (err) => {
    const code = err.response?.data?.code;
    if (err.response?.status === 401 && typeof code === 'string' && code.startsWith('AUTH_')) onUnauthorized?.();
    return Promise.reject(err);
  }
);

export const errorMessage = (err) =>
  err.response?.data?.message || (err.code === 'ECONNABORTED' ? 'The request timed out.' : err.message === 'Network Error' ? 'Cannot reach the server.' : err.message || 'Something went wrong.');
export const errorCode = (err) => err.response?.data?.code;
export const fieldErrors = (err) => err.response?.data?.details || [];

export default api;
