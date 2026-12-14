import dotenv from 'dotenv';
import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { connectDatabase } from './config/database.js';
import authRoutes from './routes/authRoutes.js';
import clientRoutes from './routes/clientRoutes.js';
import documentRoutes from './routes/documentRoutes.js';
import activityRoutes from './routes/activityRoutes.js';
import clientInvitationRoutes from './routes/clientInvitationRoutes.js';
import clientPortalRoutes from './routes/clientPortalRoutes.js';
import settingsRoutes from './routes/settingsRoutes.js';
import documentRequestRoutes from './routes/documentRequestRoutes.js';
import { startReminderScheduler } from './services/reminderScheduler.js';
import { isOriginAllowed } from './utils/origins.js';

dotenv.config({ path: new URL('../.env', import.meta.url) });

const app = express();
const PORT = process.env.PORT || 5005;

if (process.env.NODE_ENV === 'production' || Boolean(process.env.RENDER)) {
  app.set('trust proxy', 1);
}

app.use(helmet());
app.use(
  cors({
    origin(origin, callback) {
      if (isOriginAllowed(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: ['Content-Type', 'X-CSRF-Token'],
  })
);
app.use(express.json({ limit: '100kb' }));
app.use(cookieParser());

app.get('/api/health', (_req, res) => {
  res.json({
    success: true,
    service: 'taxora-backend',
    status: 'ok',
  });
});

app.use('/api/auth', authRoutes);
app.use('/api/clients', clientRoutes);
app.use('/api/documents', documentRoutes);
app.use('/api/activity-logs', activityRoutes);
app.use('/api/client-invitations', clientInvitationRoutes);
app.use('/api/client-portal', clientPortalRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/document-requests', documentRequestRoutes);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({
    success: false,
    message: 'API endpoint not found.',
  });
});

// Central error handler
app.use((err, req, res, _next) => {
  const statusCode = err.statusCode || err.$metadata?.httpStatusCode || 500;
  const message =
    statusCode === 500 && process.env.NODE_ENV === 'production'
      ? 'Internal server error.'
      : err.message || 'Internal server error.';

  if (statusCode >= 500) {
    console.error('[Server Error]', {
      method: req.method,
      path: req.originalUrl,
      statusCode,
      name: err.name,
      code: err.code || err.Code,
      message: err.message,
    });
  }

  res.status(statusCode).json({
    success: false,
    message,
    ...(err.code ? { code: err.code } : {}),
  });
});

process.on('unhandledRejection', (reason) => {
  console.error('[Unhandled Rejection]', reason?.message || reason);
});

process.on('uncaughtException', (err) => {
  console.error('[Uncaught Exception]', err?.message || err);
});

async function startServer() {
  try {
    await connectDatabase();
    startReminderScheduler();
    app.listen(PORT, () => {
      console.log(`Taxora Backend running on http://localhost:${PORT}`);
    });
  } catch (error) {
    console.error('Startup failed:', error.message);
    process.exit(1);
  }
}

startServer();
