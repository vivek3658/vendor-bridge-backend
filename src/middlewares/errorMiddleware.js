/**
 * Global Error Handler Middleware
 */
const errorHandler = (err, req, res, next) => {
  let error = {
    statusCode: err.statusCode || 500,
    message: err.message || 'Internal Server Error'
  };

  // Log full stack trace in development
  if (process.env.NODE_ENV !== 'production') {
    console.error('Error Details:', err);
  }

  // Mongoose duplicate key error (11000)
  if (err.code === 11000) {
    error.message = `Duplicate value entered for field: ${Object.keys(err.keyValue).join(', ')}`;
    error.statusCode = 400;
  }

  // Mongoose Validation Error
  if (err.name === 'ValidationError') {
    error.message = Object.values(err.errors).map(val => val.message).join(', ');
    error.statusCode = 400;
  }

  // Mongoose Cast Error (Invalid ObjectId)
  if (err.name === 'CastError') {
    error.message = `Resource not found with id of ${err.value}`;
    error.statusCode = 404;
  }

  // JWT Errors
  if (err.name === 'JsonWebTokenError') {
    error.message = 'Not authorized, invalid token';
    error.statusCode = 401;
  }
  
  if (err.name === 'TokenExpiredError') {
    error.message = 'Not authorized, token expired';
    error.statusCode = 401;
  }

  res.status(error.statusCode).json({
    success: false,
    message: error.message
  });
};

module.exports = errorHandler;
