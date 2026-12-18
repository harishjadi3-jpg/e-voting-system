import api from './api.js';

// The single-use voting token lives only in memory: a refresh discards it (and the user re-verifies).
let current = null;
export const voteToken = {
  set: (electionId, token, expiresInSeconds) => { current = { electionId, token, expiresAt: Date.now() + expiresInSeconds * 1000 }; },
  get: (electionId) => (current && current.electionId === electionId && current.expiresAt > Date.now() ? current : null),
  clear: () => { current = null; },
};

export async function authorize(electionId) {
  const { data } = await api.post('/voting/authorize', { electionId });
  voteToken.set(electionId, data.votingToken, data.expiresInSeconds);
  return data;
}

export async function submitVote(electionId, candidateId) {
  const t = voteToken.get(electionId);
  if (!t) throw Object.assign(new Error('Voting authorization expired'), { expiredToken: true });
  const { data } = await api.post('/voting/submit', { electionId, candidateId }, { headers: { 'X-Voting-Token': t.token } });
  voteToken.clear();
  return data;
}
export const getStatus = (electionId) => api.get(`/voting/status/${electionId}`).then((r) => r.data.status);
