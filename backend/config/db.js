const mongoose = require('mongoose');

async function connectDB(uri) {
  const mongoUri = uri || process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/civicfix_db';
  mongoose.set('strictQuery', true);
  const hasDbPath = /mongodb(?:\+srv)?:\/\/[^/]+\/[^?]+/.test(mongoUri);
  await mongoose.connect(mongoUri, hasDbPath ? {} : { dbName: 'civicfix_db' });
  return mongoose.connection;
}

module.exports = { connectDB };
