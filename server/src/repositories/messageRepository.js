/**
 * @file Message data-access helpers: receipt status aggregation, batch hydration, and system activity messages.
 */
const Message = require('../models/Message');
const Chat = require('../models/Chat');
const { isValidObjectId, findUsersByIds } = require('./userRepository');

/**
 * Computes aggregate tick status across all recipients:
 * - 'seen': every recipient has seenAt
 * - 'delivered': every recipient has deliveredAt
 * - 'sent': at least one recipient has not received it yet
 */
function computeMessageStatus(receipts) {
  if (!receipts || receipts.length === 0) return 'sent';
  if (receipts.every((r) => r.seenAt != null)) return 'seen';
  if (receipts.every((r) => r.deliveredAt != null)) return 'delivered';
  return 'sent';
}

/** Maps raw receipt subdocuments into clean API receipt objects with resolved user names. */
function mapReceipts(rawReceipts, userMap, getNameFn) {
  return (rawReceipts || [])
    .map((r) => {
      const uid = String(r.userId);
      return {
        userId: uid,
        name: getNameFn(userMap.get(uid)),
        deliveredAt: r.deliveredAt != null ? Number(r.deliveredAt) : null,
        seenAt: r.seenAt != null ? Number(r.seenAt) : null,
      };
    })
    .sort((a, b) => a.userId.localeCompare(b.userId));
}

/** Batch-hydrates message documents with sender name/color, receipts, and computed tick status. */
async function hydrateMessages(messageDocs) {
  if (!messageDocs || messageDocs.length === 0) return [];

  const userIdsSet = new Set();
  for (const m of messageDocs) {
    if (m.senderId) userIdsSet.add(String(m.senderId));
    for (const r of m.receipts || []) {
      if (r.userId) userIdsSet.add(String(r.userId));
    }
  }

  const users = await findUsersByIds(Array.from(userIdsSet), '_id name avatarColor');
  const userMap = new Map(users.map((u) => [String(u._id), u]));

  return messageDocs.map((m) => {
    const sender = userMap.get(String(m.senderId));
    const receipts = mapReceipts(m.receipts, userMap, (u) => (u ? u.name : 'Unknown'));
    return {
      id: String(m._id),
      chatId: String(m.chatId),
      senderId: String(m.senderId),
      senderName: sender ? sender.name : 'Unknown',
      senderAvatarColor: sender ? sender.avatarColor : '#00a884',
      type: m.type || 'text',
      content: m.content,
      isForwarded: Boolean(m.isForwarded),
      editedAt: m.editedAt != null ? Number(m.editedAt) : null,
      clientTempId: m.clientTempId || null,
      createdAt: Number(m.createdAt),
      status: computeMessageStatus(receipts),
      receipts,
    };
  });
}

/** Fetches and hydrates a single message by its ObjectId. */
async function getHydratedMessageById(messageId) {
  if (!isValidObjectId(String(messageId))) return null;
  const doc = await Message.findById(messageId).lean();
  if (!doc) return null;
  const [hydrated] = await hydrateMessages([doc]);
  return hydrated;
}

/**
 * Inserts a centered system activity message (e.g. group join/leave, call log) and bumps `chats.updatedAt`.
 */
async function insertSystemMessage(chatId, actorUserId, content, customTimestamp) {
  const now = typeof customTimestamp === 'number' ? customTimestamp : Date.now();
  const msg = await Message.create({
    chatId,
    senderId: actorUserId,
    type: 'system',
    content: String(content),
    isForwarded: false,
    clientTempId: null,
    createdAt: now,
    receipts: [],
  });
  await Chat.updateOne({ _id: chatId }, { $set: { updatedAt: now } });
  return getHydratedMessageById(msg._id);
}

/** Recomputes aggregate status and receipts for `messageIds` (used after delivery/seen sweeps). */
async function getMessageStatusUpdates(messageIds) {
  if (!messageIds || messageIds.length === 0) return [];
  const uniqueIds = [...new Set(messageIds.map((id) => String(id)).filter(isValidObjectId))];
  if (uniqueIds.length === 0) return [];

  const msgDocs = await Message.find({ _id: { $in: uniqueIds } })
    .select('_id chatId receipts')
    .lean();

  const userIdsSet = new Set();
  for (const m of msgDocs) {
    for (const r of m.receipts || []) {
      userIdsSet.add(String(r.userId));
    }
  }
  const users = await findUsersByIds(Array.from(userIdsSet), '_id name');
  const userMap = new Map(users.map((u) => [String(u._id), u.name]));

  return msgDocs.map((m) => {
    const receipts = mapReceipts(m.receipts, userMap, (name) => name || 'Unknown');
    return {
      chatId: String(m.chatId),
      messageId: String(m._id),
      status: computeMessageStatus(receipts),
      receipts,
    };
  });
}

module.exports = {
  computeMessageStatus,
  hydrateMessages,
  getHydratedMessageById,
  insertSystemMessage,
  getMessageStatusUpdates,
};
