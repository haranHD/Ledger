const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const Admin = require('../models/Admin');
const { AppError, asyncHandler } = require('../middleware/errorHandler');
const { getJwtSecret } = require('../middleware/auth');

function signToken(adminId) {
  return jwt.sign({ id: adminId }, getJwtSecret(), {
    expiresIn: process.env.JWT_EXPIRES_IN || '7d',
  });
}

const login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;

  if (!email || !password) {
    throw new AppError('Email and password are required.', 400, 'REQUIRED_FIELD_MISSING');
  }

  const admin = await Admin.findOne({ email: String(email).toLowerCase().trim() }).select('+passwordHash');
  if (!admin) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  const isMatch = await admin.comparePassword(String(password));
  if (!isMatch) {
    throw new AppError('Invalid email or password.', 401, 'INVALID_CREDENTIALS');
  }

  const token = signToken(admin._id);

  res.status(200).json({
    success: true,
    token,
    admin: {
      id: admin._id,
      name: admin.name,
      email: admin.email,
      createdAt: admin.createdAt,
    },
  });
});

const getMe = asyncHandler(async (req, res) => {
  res.status(200).json({
    success: true,
    admin: {
      id: req.admin._id,
      name: req.admin.name,
      email: req.admin.email,
      createdAt: req.admin.createdAt,
    },
  });
});

const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  if (!currentPassword || !newPassword) {
    throw new AppError(
      'Current password and new password are required.',
      400,
      'REQUIRED_FIELD_MISSING'
    );
  }
  if (String(newPassword).length < 8) {
    throw new AppError(
      'New password must be at least 8 characters long.',
      400,
      'PASSWORD_TOO_SHORT'
    );
  }

  const admin = await Admin.findById(req.admin._id).select('+passwordHash');
  if (!admin) {
    throw new AppError('Administrator not found.', 404, 'ADMIN_NOT_FOUND');
  }

  const valid = await admin.comparePassword(String(currentPassword));
  if (!valid) {
    throw new AppError('Current password is incorrect.', 401, 'INCORRECT_CURRENT_PASSWORD');
  }

  admin.passwordHash = await bcrypt.hash(String(newPassword), 12);
  await admin.save();

  res.status(200).json({
    success: true,
    messageCode: 'PASSWORD_UPDATED',
    message: 'Password updated successfully.',
  });
});

module.exports = {
  login,
  getMe,
  changePassword,
};
