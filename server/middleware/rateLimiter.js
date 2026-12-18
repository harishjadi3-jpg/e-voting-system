import rateLimit from 'express-rate-limit';

const make = (windowMs, limit, message, keyGenerator) =>
  rateLimit({
    windowMs,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { success: false, code: 'RATE_LIMITED', message },
    ...(keyGenerator ? { keyGenerator } : {}),
  });

const perUserElection = (req) => `${req.user?._id}:${req.body?.electionId ?? ''}`;

export const apiLimiter = make(15 * 60 * 1000, 600, 'Too many requests. Please slow down.');
export const authLimiter = make(15 * 60 * 1000, 10, 'Too many attempts. Try again in 15 minutes.');
// Must be mounted AFTER protect (keyed by user + election)
export const faceLimiter = make(10 * 60 * 1000, 5, 'Too many face verification attempts. Wait 10 minutes.', perUserElection);
export const webauthnLimiter = make(10 * 60 * 1000, 20, 'Too many device verification attempts.', (req) => String(req.user?._id));
export const votingLimiter = make(10 * 60 * 1000, 20, 'Too many voting requests.', (req) => String(req.user?._id));
