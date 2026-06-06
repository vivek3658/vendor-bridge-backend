/**
 * Middleware to restrict access to specific roles
 * @param  {...string} roles - The list of roles that are authorized to access this route
 */
const restrictTo = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Not authorized, session user details missing.'
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Forbidden: Access restricted. You do not have the required role privileges.`
      });
    }

    next();
  };
};

module.exports = { restrictTo };
