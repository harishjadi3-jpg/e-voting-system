import { startRegistration, startAuthentication, browserSupportsWebAuthn, platformAuthenticatorIsAvailable } from '@simplewebauthn/browser';
import api from './api.js';

// ---- Face (frames go to OUR backend, which calls the AI service; the browser never sees a "verified" flag it can forge) ----
export const verifyFace = (electionId, frames) => api.post('/face/verify', { electionId, frames }).then((r) => r.data);

// ---- WebAuthn ----
export const webauthnSupport = async () => ({
  supported: browserSupportsWebAuthn(),
  platform: browserSupportsWebAuthn() ? await platformAuthenticatorIsAvailable() : false,
});
export const listCredentials = () => api.get('/webauthn/credentials').then((r) => r.data.credentials);

export async function registerDevice(label) {
  const { data } = await api.post('/webauthn/register/options');
  const response = await startRegistration({ optionsJSON: data.options });
  await api.post('/webauthn/register/verify', { response, label });
}

export async function authenticateDevice(electionId) {
  const { data } = await api.post('/webauthn/authenticate/options', { electionId });
  const response = await startAuthentication({ optionsJSON: data.options });
  await api.post('/webauthn/authenticate/verify', { electionId, response });
}
