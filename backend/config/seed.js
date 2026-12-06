const bcrypt = require('bcryptjs');
const Admin = require('../models/Admin');

let seededPromise = null;

/**
 * Ensures at least one administrator exists using env defaults.
 * Safe across concurrent serverless cold starts.
 */
async function ensureDefaultAdmin() {
  if (seededPromise) {
    return seededPromise;
  }

  seededPromise = (async () => {
    const existingCount = await Admin.countDocuments();
    if (existingCount > 0) {
      return null;
    }

    const name = process.env.ADMIN_NAME || 'Ledger Administrator';
    const email = (process.env.ADMIN_EMAIL || 'admin@ledger.local').toLowerCase().trim();
    const password = process.env.ADMIN_PASSWORD || 'Admin@1234';

    const passwordHash = await bcrypt.hash(password, 12);
    try {
      const admin = await Admin.create({ name, email, passwordHash });
      console.log(`Initial admin account created: ${admin.email}`);
      return admin;
    } catch (err) {
      if (err && err.code === 11000) {
        return null;
      }
      throw err;
    }
  })().catch((err) => {
    seededPromise = null;
    throw err;
  });

  return seededPromise;
}

function resetSeedCache() {
  seededPromise = null;
}

module.exports = {
  ensureDefaultAdmin,
  resetSeedCache,
};
