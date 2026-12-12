/**
 * @file User data-access helpers and API serializer.
 */
const mongoose = require('mongoose');
const User = require('../models/User');

/** Validates that a string is a canonical 24-hex MongoDB ObjectId. */
function isValidObjectId(id) {
  return (
    typeof id === 'string' &&
    mongoose.Types.ObjectId.isValid(id) &&
    String(new mongoose.Types.ObjectId(id)) === id
  );
}

/**
 * Format a Mongoose User document into a clean API response object.
 */
function formatUser(doc, isUserOnlineFn) {
  if (!doc) return null;
  const id = String(doc._id || doc.id);
  const isOnline = typeof isUserOnlineFn === 'function' ? Boolean(isUserOnlineFn(id)) : false;
  return {
    id,
    phone: doc.phone,
    name: doc.name,
    about: doc.about || 'Hey there! I am using MiniWhatsApp.',
    avatarColor: doc.avatarColor,
    lastSeen: isOnline ? null : doc.lastSeen != null ? Number(doc.lastSeen) : null,
    isOnline,
    createdAt: Number(doc.createdAt),
  };
}

/** Fetches a single lean user document by ObjectId (returns null if invalid/missing). */
async function findUserById(userId, select = null) {
  if (!isValidObjectId(String(userId))) return null;
  const query = User.findById(userId);
  if (select) query.select(select);
  return query.lean();
}

/** Batch-fetches lean user documents for hydration (avoids N+1 queries). */
async function findUsersByIds(userIds, select = null) {
  if (!userIds || userIds.length === 0) return [];
  const query = User.find({ _id: { $in: userIds } });
  if (select) query.select(select);
  return query.lean();
}

module.exports = {
  isValidObjectId,
  formatUser,
  findUserById,
  findUsersByIds,
};
