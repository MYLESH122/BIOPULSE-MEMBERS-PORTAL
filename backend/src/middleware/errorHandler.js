import { ZodError } from 'zod';
import { HttpError } from '../utils/httpError.js';

export function notFoundHandler(req, _res, next) {
  next(new HttpError(404, `Route not found: ${req.method} ${req.originalUrl}`));
}

export function errorHandler(err, _req, res, _next) {
  if (err instanceof ZodError) {
    return res.status(400).json({
      success: false,
      error: 'Validation failed',
      details: err.errors.map((e) => ({
        field: e.path.join('.'),
        message: e.message,
      })),
    });
  }

  if (err?.code === 'LIMIT_FILE_SIZE') {
    return res.status(413).json({
      success: false,
      error: 'Uploaded file exceeds maximum allowed size.',
    });
  }

  const statusCode = err?.statusCode || 500;
  const message = err?.message || 'Internal server error';

  if (statusCode >= 500) {
    console.error('[BioPulse Backend Error]', err);
  }

  return res.status(statusCode).json({
    success: false,
    error: message,
    ...(err?.details ? { details: err.details } : {}),
  });
}
