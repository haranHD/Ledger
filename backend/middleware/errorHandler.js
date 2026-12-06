class AppError extends Error {
  constructor(message, statusCode = 500, errorCode = 'SERVER_ERROR', params = null, details = null) {
    super(message);
    this.statusCode = statusCode;
    this.errorCode = errorCode;
    this.params = params;
    this.details = details;
    this.isOperational = true;
    Error.captureStackTrace(this, this.constructor);
  }
}

function asyncHandler(fn) {
  return function wrappedHandler(req, res, next) {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function notFound(req, res, next) {
  next(
    new AppError(`Route not found: ${req.method} ${req.originalUrl}`, 404, 'ROUTE_NOT_FOUND', {
      method: req.method,
      path: req.originalUrl,
    })
  );
}

function errorHandler(err, req, res, next) {
  let statusCode = err.statusCode || 500;
  let errorCode = err.errorCode || 'SERVER_ERROR';
  let message = err.message || 'Internal server error';
  let params = err.params || undefined;
  let details = err.details || undefined;

  if (err.name === 'ValidationError') {
    statusCode = 400;
    const fields = Object.keys(err.errors || {});
    const messages = Object.values(err.errors).map((e) => e.message);
    message = messages[0] || 'Validation failed';
    details = messages;

    if (fields.includes('phone')) {
      errorCode = 'INVALID_PHONE_NUMBER';
    } else if (fields.includes('name')) {
      errorCode = 'INVALID_CUSTOMER_NAME';
    } else if (fields.includes('amount')) {
      errorCode = 'INVALID_AMOUNT';
    } else if (fields.includes('date')) {
      errorCode = 'INVALID_DATE';
    } else if (fields.includes('email')) {
      errorCode = 'INVALID_EMAIL';
    } else {
      errorCode = 'VALIDATION_ERROR';
    }
  } else if (err.name === 'CastError') {
    statusCode = 400;
    errorCode = err.path === '_id' || err.path === 'customerId' ? 'INVALID_CUSTOMER_ID' : 'VALIDATION_ERROR';
    message = `Invalid ${err.path}: ${err.value}`;
  } else if (err.code === 11000) {
    statusCode = 409;
    const duplicateField = Object.keys(err.keyPattern || err.keyValue || {})[0] || 'field';
    if (duplicateField === 'phone') {
      errorCode = 'DUPLICATE_PHONE';
      message = 'A customer with this phone number already exists.';
    } else if (duplicateField === 'customerId') {
      errorCode = 'DUPLICATE_CUSTOMER_ID';
      message = 'A customer with this Customer ID already exists.';
    } else if (duplicateField === 'email') {
      errorCode = 'DUPLICATE_EMAIL';
      message = 'An administrator with this email already exists.';
    } else {
      errorCode = 'VALIDATION_ERROR';
      message = `Duplicate value for ${duplicateField}.`;
    }
  }

  if (statusCode >= 500) {
    console.error('[Server Error]', err);
    errorCode = 'SERVER_ERROR';
    message = 'An unexpected server error occurred. Please try again.';
    details = undefined;
    params = undefined;
  }

  res.status(statusCode).json({
    success: false,
    errorCode,
    message,
    ...(params ? { params } : {}),
    ...(details ? { details } : {}),
  });
}

module.exports = {
  AppError,
  asyncHandler,
  notFound,
  errorHandler,
};
