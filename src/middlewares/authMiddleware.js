const jwt = require('jsonwebtoken');
const User = require('../models/User');

/**
 * Middleware to protect routes with JWT Bearer Token validation
 */
const protect = async (req, res, next) => {
  let token;

  if (
    req.headers.authorization &&
    req.headers.authorization.startsWith('Bearer')
  ) {
    try {
      // Get token from header
      token = req.headers.authorization.split(' ')[1];

      // Verify token
      const decoded = jwt.verify(token, process.env.JWT_SECRET || 'vendorbridge_super_secret_jwt_key_2026');

      // Get user from token and attach to request
      // Scalability tip: only select necessary fields to reduce DB load
      req.user = await User.findById(decoded.id).select('-password').lean();
      
      if (!req.user) {
        return res.status(401).json({
          success: false,
          message: 'Not authorized, user no longer exists.'
        });
      }

      if (req.user.status === 'Blocked') {
        return res.status(403).json({
          success: false,
          message: 'Forbidden: Your account has been blocked by the administrator.'
        });
      }

      next();
    } catch (error) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized, token validation failed.'
      });
    }
  }

  if (!token) {
    return res.status(401).json({
      success: false,
      message: 'Not authorized, no token provided.'
    });
  }
};

module.exports = { protect };
