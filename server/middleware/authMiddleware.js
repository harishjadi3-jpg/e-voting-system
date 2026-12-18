import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { HttpError } from '../utils/HttpError.js';
import { asyncHandler } from '../utils/asyncHandler.js';

export const signAuthToken = (user) =>
  jwt.sign({ role: user.role }, env.JWT_SECRET, {
    subject: String(user._id),
    audience: 'auth',
    issuer: 'secure-voting',
    expiresIn: env.JWT_EXPIRES_IN,
    algorithm: 'HS256',
  });

// Role is always re-read from the database, never trusted from the token.
export const protect = asyncHandler(async (req, res, next) => {
  const header = req.get('Authorization') || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) throw new HttpError(401, 'Authentication required', 'AUTH_REQUIRED');
  let payload;
  try {
    payload = jwt.verify(token, env.JWT_SECRET, { audience: 'auth', issuer: 'secure-voting', algorithms: ['HS256'] });
  } catch {
    throw new HttpError(401, 'Invalid or expired session', 'AUTH_INVALID');
  }
  const user = await User.findById(payload.sub).select('-password'); // profileImage.data excluded by select:false
  if (!user || !user.isActive) throw new HttpError(401, 'Account not found or disabled', 'AUTH_INVALID');
  req.user = user;
  next();
});

// Voting-flow endpoints are only for the `user` role (admin accounts can never vote).
export const requireVoterRole = (req, res, next) => {
  if (req.user?.role !== 'user')
    return next(new HttpError(403, 'Admin accounts cannot vote. Use a separate eligible user account.', 'ADMIN_ACCOUNT'));
  next();
};
