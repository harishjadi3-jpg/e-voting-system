import { z } from 'zod';
import { HttpError } from './HttpError.js';

export const objectId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id');

export const validate = (schema, source = 'body') => (req, res, next) => {
  const r = schema.safeParse(req[source]);
  if (!r.success) return next(r.error);
  req[source] = r.data;
  next();
};

export const validateParams = (...names) => (req, res, next) => {
  for (const n of names) {
    if (!/^[a-f\d]{24}$/i.test(req.params[n] || '')) return next(new HttpError(400, `Invalid ${n}`, 'INVALID_ID'));
  }
  next();
};
