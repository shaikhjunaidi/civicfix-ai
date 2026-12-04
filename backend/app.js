const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const session = require('express-session');
const MongoStore = require('connect-mongo');
const rateLimit = require('express-rate-limit');

const { attachUser } = require('./middleware/auth');
const { errorHandler } = require('./middleware/errorHandler');
const { UPLOAD_DIR } = require('./middleware/upload');

const authRoutes = require('./routes/authRoutes');
const complaintRoutes = require('./routes/complaintRoutes');
const adminRoutes = require('./routes/adminRoutes');
const municipalRoutes = require('./routes/municipalRoutes');
const workerRoutes = require('./routes/workerRoutes');
const verificationRoutes = require('./routes/verificationRoutes');
const aiRoutes = require('./routes/aiRoutes');
const analyticsRoutes = require('./routes/analyticsRoutes');
const notificationRoutes = require('./routes/notificationRoutes');

function createApp({ mongoUrl } = {}) {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      crossOriginResourcePolicy: { policy: 'cross-origin' },
    })
  );

  const allowedOrigins = [
    process.env.FRONTEND_URL || 'http://localhost:5173',
    process.env.RENDER_EXTERNAL_URL,
    process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : null,
  ].filter(Boolean);

  app.use(
    cors({
      origin: allowedOrigins,
      credentials: true,
    })
  );

  app.use(express.json({ limit: '2mb' }));
  app.use(express.urlencoded({ extended: true }));
  app.use(cookieParser());

  const sessionConfig = {
    name: 'civicfix.sid',
    secret: process.env.SESSION_SECRET || 'civicfix_dev_secret_change_me',
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    },
  };

  if (mongoUrl) {
    const hasDbPath = /mongodb(?:\+srv)?:\/\/[^/]+\/[^?]+/.test(mongoUrl);
    sessionConfig.store = MongoStore.create({
      mongoUrl,
      ...(hasDbPath ? {} : { dbName: 'civicfix_db' }),
      ttl: 7 * 24 * 60 * 60,
    });
  }

  app.use(session(sessionConfig));

  const apiLimiter = rateLimit({
    windowMs: Number(process.env.RATE_LIMIT_WINDOW_MIN || 15) * 60 * 1000,
    max: Number(process.env.RATE_LIMIT_MAX || 500),
    standardHeaders: true,
    legacyHeaders: false,
  });
  app.use('/api', apiLimiter);

  app.use('/uploads', express.static(UPLOAD_DIR));

  app.use(attachUser);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'civicfix-backend', database: 'mongodb' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/complaints', complaintRoutes);
  app.use('/api/admin', adminRoutes);
  app.use('/api/municipal', municipalRoutes);
  app.use('/api/worker', workerRoutes);
  app.use('/api/verification', verificationRoutes);
  app.use('/api/ai', aiRoutes);
  app.use('/api/analytics', analyticsRoutes);
  app.use('/api/notifications', notificationRoutes);

  // Serve built React frontend in production if present
  const distDir = path.resolve(__dirname, '../frontend/dist');
  app.use(express.static(distDir));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/uploads')) {
      return next();
    }
    const indexHtml = path.join(distDir, 'index.html');
    res.sendFile(indexHtml, (err) => {
      if (err) next();
    });
  });

  app.use(errorHandler);
  return app;
}

module.exports = { createApp };
