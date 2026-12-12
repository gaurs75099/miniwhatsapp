/**
 * @file Express + Socket.IO application factory and HTTP server entry point.
 */
const http = require('http');
const express = require('express');
const cors = require('cors');
const { Server } = require('socket.io');

const config = require('./config/env');
const { connectDb } = require('./db/connection');
const { createAuthMiddleware } = require('./middleware/auth');
const { setupSocket } = require('./socket');
const { createAuthRouter } = require('./routes/auth');
const { createUsersRouter } = require('./routes/users');
const { createChatsRouter } = require('./routes/chats');
const { createAiRouter } = require('./routes/ai');
const { notFoundHandler, errorHandler } = require('./utils/errors');

/**
 * Creates and wires the Express app, Socket.IO server, MongoDB connection, and API routes.
 */
async function createApp(options = {}) {
  const { mode: dbMode, closeDb } = await connectDb({
    mongoUri: options.mongoUri,
    inMemory: Boolean(options.inMemory),
  });

  const app = express();
  const server = http.createServer(app);

  const corsOptions = {
    origin: options.clientOrigin || (config.IS_DEV ? true : config.CLIENT_ORIGIN),
    credentials: true,
  };

  app.use(cors(corsOptions));
  app.use(express.json());

  const io = new Server(server, {
    cors: corsOptions,
  });

  const { isUserOnline } = setupSocket(io);
  const requireAuth = createAuthMiddleware();

  app.get('/', (req, res) => {
    res.json({
      ok: true,
      service: 'miniwhatsapp-server',
      db: 'mongodb',
      dbMode,
      message: 'MiniWhatsApp API server is running. Open the React client at https://localhost:5173 (or https://<LAN-IP>:5173).',
    });
  });

  app.get('/api/health', (req, res) => {
    res.json({
      ok: true,
      service: 'miniwhatsapp-server',
      db: 'mongodb',
      dbMode,
      timestamp: Date.now(),
    });
  });

  app.use('/api/auth', createAuthRouter(requireAuth, isUserOnline));
  app.use('/api/users', createUsersRouter(requireAuth, isUserOnline));
  app.use('/api/chats', createChatsRouter(requireAuth, io, isUserOnline));
  app.use('/api/ai', createAiRouter(requireAuth));

  app.use('/api', notFoundHandler);
  app.use(errorHandler);

  return { app, server, io, closeDb, isUserOnline, dbMode };
}

if (require.main === module) {
  process.on('unhandledRejection', (reason) => {
    console.error('Unhandled Rejection:', reason);
  });
  process.on('uncaughtException', (err) => {
    console.error('Uncaught Exception:', err);
  });

  (async () => {
    const { server, io, closeDb } = await createApp();

    server.on('error', (err) => {
      if (err && err.code === 'EADDRINUSE') {
        console.error(`Port ${config.PORT} is already in use. Stop the other server process or change PORT.`);
      } else {
        console.error('Server listen error:', err);
      }
      process.exit(1);
    });

    server.listen(config.PORT, '0.0.0.0', () => {
      console.log(`MiniWhatsApp server running on http://localhost:${config.PORT} (MongoDB)`);
    });

    const shutdown = async () => {
      io.close();
      server.close(async () => {
        await closeDb();
        process.exit(0);
      });
    };
    process.on('SIGINT', shutdown);
    process.on('SIGTERM', shutdown);
  })().catch((err) => {
    console.error('Failed to start MiniWhatsApp server:', err);
    process.exit(1);
  });
}

module.exports = { createApp };
