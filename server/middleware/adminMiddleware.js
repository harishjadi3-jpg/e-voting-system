import { HttpError } from '../utils/HttpError.js';

export const requireAdmin = (req, res, next) => {
  if (req.user?.role !== 'admin') return next(new HttpError(403, 'College administrator access required', 'FORBIDDEN'));
  next();
};

export const requireSuperAdmin = (req, res, next) => {
  if (req.user?.role !== 'super_admin') return next(new HttpError(403, 'Main administrator access required', 'FORBIDDEN'));
  next();
};
