import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { HttpError } from '../utils/HttpError.js';

// Validates the short-lived, election-specific voting token (header: X-Voting-Token).
// Single use is enforced later, inside the vote transaction, via VotingSession.used.
export const requireVotingToken = (req, res, next) => {
  const token = req.get('X-Voting-Token');
  if (!token) return next(new HttpError(401, 'Voting authorization required', 'VOTING_AUTH_REQUIRED'));
  try {
    const p = jwt.verify(token, env.JWT_SECRET, {
      audience: 'voting-authorization',
      issuer: 'secure-voting',
      algorithms: ['HS256'],
    });
    if (p.sub !== String(req.user._id) || p.eid !== String(req.body.electionId)) throw new Error('mismatch');
    req.votingAuth = { jti: p.jti };
    next();
  } catch {
    next(new HttpError(401, 'Invalid or expired voting authorization', 'VOTING_AUTH_INVALID'));
  }
};
