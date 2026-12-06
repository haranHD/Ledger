const mongoose = require('mongoose');

let transactionsSupported = false;
let cachedConnectionPromise = null;

/**
 * Connect to MongoDB (local or MongoDB Atlas) with connection caching
 * for serverless environments such as Vercel.
 */
async function connectDB(uri) {
  const mongoUri = uri || process.env.MONGO_URI || 'mongodb://127.0.0.1:27017/ledger_db';

  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (cachedConnectionPromise) {
    return cachedConnectionPromise;
  }

  mongoose.set('strictQuery', true);
  cachedConnectionPromise = mongoose
    .connect(mongoUri, {
      serverSelectionTimeoutMS: 10000,
      maxPoolSize: 10,
    })
    .then(async (conn) => {
      try {
        const admin = conn.connection.db.admin();
        const hello = await admin.command({ hello: 1 });
        transactionsSupported = Boolean(hello.setName || hello.msg === 'isdbgrid');
      } catch (err) {
        transactionsSupported = false;
      }

      const hostDisplay = conn.connection.port
        ? `${conn.connection.host}:${conn.connection.port}`
        : conn.connection.host;
      console.log(
        `MongoDB connected: ${hostDisplay}/${conn.connection.name} (ACID transactions: ${
          transactionsSupported ? 'enabled' : 'standalone-fallback'
        })`
      );
      return conn;
    })
    .catch((err) => {
      cachedConnectionPromise = null;
      throw err;
    });

  return cachedConnectionPromise;
}

function isTransactionsSupported() {
  return transactionsSupported;
}

function resetConnectionCache() {
  cachedConnectionPromise = null;
  transactionsSupported = false;
}

module.exports = {
  connectDB,
  isTransactionsSupported,
  resetConnectionCache,
};
