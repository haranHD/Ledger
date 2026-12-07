require('dotenv').config();
const { connectDB } = require('./config/db');
const { ensureDefaultAdmin } = require('./config/seed');
const migrateVehicles = require('./config/migrateVehicles');
const createApp = require('./app');

const PORT = Number(process.env.PORT) || 5000;

async function startServer() {
  try {
    await connectDB();
    await ensureDefaultAdmin();
    await migrateVehicles();

    const app = createApp();
    app.listen(PORT, () => {
      console.log(`Ledger API server running on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('Failed to start server:', err);
    process.exit(1);
  }
}

startServer();
