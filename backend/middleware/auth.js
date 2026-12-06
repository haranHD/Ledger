const jwt = require('jsonwebtoken');
const Admin = require('../models/Admin');
const { AppError, asyncHandler } = require('./errorHandler');

function getJwtSecret() {
  return process.env.JWT_SECRET || 'dev_ledger_jwt_secret_change_in_production';
}

const protect = asyncHandler(async (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    throw new AppError('Authentication required. Please sign in.', 401, 'UNAUTHORIZED');
  }

  const token = authHeader.split(' ')[1];
  if (!token) {
    throw new AppError('Invalid authentication token.', 401, 'UNAUTHORIZED');
  }

  let decoded;
  try {
    decoded = jwt.verify(token, getJwtSecret());
  } catch (err) {
    throw new AppError(
      'Your session has expired or is invalid. Please sign in again.',
      401,
      'SESSION_EXPIRED'
    );
  }

  const admin = await Admin.findById(decoded.id).select('-passwordHash');
  if (!admin) {
    throw new AppError('Administrator account no longer exists.', 401, 'UNAUTHORIZED');
  }

  req.admin = admin;
  next();
});

module.exports = {
  protect,
  getJwtSecret,
};
