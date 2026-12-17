import ApiError from '../utils/ApiError.js';

const notFoundHandler = (req, _res, next) => {
  next(new ApiError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

const errorHandler = (error, _req, res, _next) => {
  const statusCode = error.statusCode || 500;
  const isSafeMessage = statusCode < 500 || error.isOperational === true;
  const response = {
    success: false,
    message: isSafeMessage
      ? error.message || 'Request failed'
      : 'Internal server error',
  };

  if (error.errors?.length) {
    response.errors = error.errors;
  }

  return res.status(statusCode).json(response);
};

export { notFoundHandler, errorHandler };
