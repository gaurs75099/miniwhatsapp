/**
 * @file Chat data-access helpers: hydrated chat summaries, membership checks, and user chat listings.
 */
const mongoose = require('mongoose');
const Chat = require('../models/Chat');
const Message = require('../models/Message');
const { isValidObjectId, formatUser, findUsersByIds } = require('./userRepository');
const { hydrateMessages } = require('./messageRepository');

/**
 * Builds a user-tailored chat summary (resolved peer for 1-on-1, members with presence,
 * latest message, and unread count where this user's `seenAt` is still null).
 */
async function getChatSummaryForUser(chatId, userId, isUserOnlineFn) {
  const cid = String(chatId);
  const uid = String(userId);
  if (!isValidObjectId(cid) || !isValidObjectId(uid)) return null;

  const chat = await Chat.findById(cid).lean();
  if (!chat || !(chat.members || []).some((m) => String(m.userId) === uid)) return null;

  const memberIds = chat.members.map((m) => String(m.userId));
  const userDocs = await findUsersByIds(memberIds);
  const userMap = new Map(userDocs.map((u) => [String(u._id), u]));

  const members = chat.members
    .map((cm) => {
      const u = userMap.get(String(cm.userId));
      return u ? { ...formatUser(u, isUserOnlineFn), role: cm.role, joinedAt: Number(cm.joinedAt) } : null;
    })
    .filter(Boolean);

  const peer = chat.type === 'direct' ? (members.find((m) => m.id !== uid) || members[0] || null) : null;

  const lastMsgDoc = await Message.findOne({ chatId: cid }).sort({ createdAt: -1, _id: -1 }).lean();
  const lastMessage = lastMsgDoc ? (await hydrateMessages([lastMsgDoc]))[0] : null;

  const unreadCount = await Message.countDocuments({
    chatId: cid,
    receipts: { $elemMatch: { userId: new mongoose.Types.ObjectId(uid), seenAt: null } },
  });

  return {
    id: cid,
    type: chat.type,
    name: chat.type === 'group' ? chat.name : (peer ? peer.name : 'Unknown'),
    description: chat.description || '',
    avatarColor: chat.type === 'group' ? chat.avatarColor : (peer ? peer.avatarColor : '#00a884'),
    createdBy: chat.createdBy ? String(chat.createdBy) : null,
    createdAt: Number(chat.createdAt),
    updatedAt: Number(chat.updatedAt),
    members,
    peer,
    lastMessage,
    unreadCount,
  };
}

/** Returns all chat IDs that `userId` belongs to (used to join Socket.IO rooms on connect). */
async function getUserChatIds(userId) {
  const uid = String(userId);
  if (!isValidObjectId(uid)) return [];
  const chats = await Chat.find({ 'members.userId': uid }).select('_id').lean();
  return chats.map((c) => String(c._id));
}

/** Checks whether `userId` is currently a member of `chatId`. */
async function isChatMember(chatId, userId) {
  const cid = String(chatId);
  const uid = String(userId);
  if (!isValidObjectId(cid) || !isValidObjectId(uid)) return false;
  return Boolean(await Chat.exists({ _id: cid, 'members.userId': uid }));
}

module.exports = {
  getChatSummaryForUser,
  getUserChatIds,
  isChatMember,
};
