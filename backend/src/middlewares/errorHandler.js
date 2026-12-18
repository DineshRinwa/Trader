/**
 * Production-Grade Global Error Handler Middleware
 * Normalizes error outputs, scrubs sensitive stacks in production,
 * and handles database disconnects / query exceptions with clear codes.
 */
export function errorHandler(err, req, res, next) {
  const isProd = process.env.NODE_ENV === 'production';
  const timestamp = new Date().toISOString();

  // Log error for server telemetry
  console.error(`[${timestamp}] [ERROR] ${req.method} ${req.originalUrl}:`, err);

  // Detect common PostgreSQL / network errors
  let status = err.statusCode || err.status || 500;
  let code = err.code || 'INTERNAL_SERVER_ERROR';
  let message = err.message || 'An unexpected internal error occurred';

  if (err.code === 'ECONNREFUSED') {
    status = 503;
    code = 'DATABASE_CONNECTION_REFUSED';
    message = 'Database server refused connection. Verify PostgreSQL instance is running.';
  } else if (err.code === 'EAI_AGAIN') {
    status = 503;
    code = 'DATABASE_HOST_UNREACHABLE';
    message = 'Database host address could not be resolved.';
  } else if (err.code === '23505') {
    status = 409;
    code = 'UNIQUE_CONSTRAINT_VIOLATION';
    message = 'A record with this identifier already exists.';
  } else if (err.name === 'ZodError') {
    status = 400;
    code = 'VALIDATION_ERROR';
    message = 'Invalid request parameters.';
  }

  res.status(status).json({
    success: false,
    error: {
      code,
      message,
      status,
      timestamp,
      path: req.originalUrl,
      details: err.details || (isProd ? null : err.stack),
    },
  });
}
