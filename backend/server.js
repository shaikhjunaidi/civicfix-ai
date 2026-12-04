const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../.env') });

const { connectDB } = require('./config/db');
const { createApp } = require('./app');
const { startEscalationScheduler } = require('./services/escalationJob');
const { seedIfEmpty } = require('./scripts/seed');

const PORT = Number(process.env.PORT || 5000);
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/civicfix_db';

async function start() {
  try {
    await connectDB(MONGODB_URI);
    console.log(`[CivicFix] Connected to MongoDB: ${MONGODB_URI}`);

    const seeded = await seedIfEmpty();
    if (seeded) {
      console.log('[CivicFix] Empty database detected — initial seed applied automatically.');
    }

    const app = createApp({ mongoUrl: MONGODB_URI });
    startEscalationScheduler();

    app.listen(PORT, () => {
      console.log(`[CivicFix] Express API listening on http://localhost:${PORT}`);
    });
  } catch (err) {
    console.error('[CivicFix] Failed to start server:', err);
    process.exit(1);
  }
}

start();
