/**
 * @file MongoDB connection bootstrapper supporting test memory DB, .env URI,
 * local MongoDB on port 27017, or automatic persistent embedded MongoDB.
 */
const fs = require('fs');
const net = require('net');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const config = require('../config/env');

/** Checks whether a TCP port is accepting connections (used to detect local MongoDB on 27017). */
function isPortOpen(host, port, timeoutMs = 1000) {
  return new Promise((resolve) => {
    const socket = net.connect(port, host);
    socket.setTimeout(timeoutMs);
    socket.on('connect', () => {
      socket.destroy();
      resolve(true);
    });
    socket.on('error', () => {
      socket.destroy();
      resolve(false);
    });
    socket.on('timeout', () => {
      socket.destroy();
      resolve(false);
    });
  });
}

const MONGO_BINARY_OPTS = { version: '6.0.14' };

/**
 * Connects Mongoose using priority:
 * 1) Ephemeral in-memory DB (for E2E tests)
 * 2) Explicit MONGODB_URI from options or .env
 * 3) Existing local mongod on 127.0.0.1:27017
 * 4) Persistent embedded MongoDB in server/data/mongodb
 */
async function connectDb(options = {}) {
  let mongod = null;
  let uri = options.mongoUri || config.MONGODB_URI;
  let mode = 'external';
  let connectOpts = { serverSelectionTimeoutMS: 8000 };

  if (options.inMemory) {
    mongod = await MongoMemoryServer.create({ binary: MONGO_BINARY_OPTS });
    uri = mongod.getUri();
    mode = 'memory-test';
    connectOpts = { dbName: 'miniwhatsapp_test' };
  } else if (uri) {
    mode = 'env-uri';
  } else if (await isPortOpen('127.0.0.1', 27017)) {
    uri = 'mongodb://127.0.0.1:27017/miniwhatsapp';
    mode = 'local-27017';
  } else {
    fs.mkdirSync(config.MONGO_DATA_DIR, { recursive: true });
    try {
      mongod = await MongoMemoryServer.create({
        binary: MONGO_BINARY_OPTS,
        instance: {
          dbPath: config.MONGO_DATA_DIR,
          storageEngine: 'wiredTiger',
        },
      });
      uri = mongod.getUri();
      mode = 'embedded-persistent';
      connectOpts = { dbName: 'miniwhatsapp' };
    } catch (err) {
      console.warn('Persistent embedded MongoDB failed, falling back to ephemeral MongoDB:', err.message);
      mongod = await MongoMemoryServer.create({ binary: MONGO_BINARY_OPTS });
      uri = mongod.getUri();
      mode = 'embedded-ephemeral';
      connectOpts = { dbName: 'miniwhatsapp' };
    }
  }

  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }

  await mongoose.connect(uri, connectOpts);

  // Ensure model indexes (unique phone, sparse directKey, message query indexes)
  const User = require('../models/User');
  const Otp = require('../models/Otp');
  const Chat = require('../models/Chat');
  const Message = require('../models/Message');
  await Promise.all([
    User.createIndexes(),
    Otp.createIndexes(),
    Chat.createIndexes(),
    Message.createIndexes(),
  ]);

  console.log(`[MongoDB] Connected (${mode})`);

  async function closeDb() {
    if (mongoose.connection.readyState !== 0) {
      await mongoose.disconnect();
    }
    if (mongod) {
      await mongod.stop();
      mongod = null;
    }
  }

  return {
    connection: mongoose.connection,
    uri,
    mode,
    closeDb,
  };
}

module.exports = { connectDb };
