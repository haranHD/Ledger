require('dotenv').config();
const { connectDB } = require('../config/db');
const { ensureDefaultAdmin } = require('../config/seed');
const createApp = require('../app');

const app = createApp();

/**
 * Vercel Serverless Function entrypoint.
 * Ensures MongoDB Atlas is connected and default admin is seeded before handling requests.
 */
module.exports = async function handler(req, res) {
  try {
    await connectDB();
    await ensureDefaultAdmin();
    return app(req, res);
  } catch (err) {
    console.error('[Serverless Init Error]', err);
    return res.status(500).json({
      success: false,
      errorCode: 'SERVER_ERROR',
      message: 'Database connection failed. Please check server configuration.',
    });
  }
};
