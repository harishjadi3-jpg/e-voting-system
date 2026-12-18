import { ZodError } from 'zod';
import mongoose from 'mongoose';
import multer from 'multer';
import { env } from '../config/env.js';
import { HttpError } from '../utils/HttpError.js';

export const notFound = (req, res, next) => next(new HttpError(404, `Route not found: ${req.method} ${req.originalUrl}`, 'NOT_FOUND'));

export function errorHandler(err, req, res, _next) {
  let status = 500, code = 'SERVER_ERROR', message = 'Something went wrong', details;

  if (err instanceof HttpError) ({ status, code, message, details } = err);
  else if (err instanceof ZodError) {
    status = 400; code = 'VALIDATION_ERROR'; message = 'Invalid request data';
    details = err.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
  } else if (err instanceof mongoose.Error.ValidationError) {
    status = 400; code = 'VALIDATION_ERROR'; message = Object.values(err.errors).map((e) => e.message).join('; ');
  } else if (err instanceof mongoose.Error.CastError) {
    status = 400; code = 'INVALID_ID'; message = 'Invalid identifier';
  } else if (err?.code === 11000) {
    status = 409; code = 'DUPLICATE'; message = 'A record with these details already exists';
  } else if (err instanceof multer.MulterError) {
    status = 400; code = 'UPLOAD_ERROR'; message = err.message;
  } else if (/replica set|Transaction numbers/i.test(err?.message || '')) {
    code = 'TRANSACTIONS_UNSUPPORTED';
    message = 'Database does not support transactions. Use MongoDB Atlas or a local replica set.';
  } else if (err?.message === 'endTime must be after startTime' || err?.message?.startsWith('registrationDeadline')) {
    status = 400; code = 'VALIDATION_ERROR'; message = err.message;
  }

  if (status >= 500) console.error(err);
  res.status(status).json({
    success: false, code, message, ...(details ? { details } : {}),
    ...(!env.isProd && status >= 500 ? { debug: err?.message } : {}),
  });
}
