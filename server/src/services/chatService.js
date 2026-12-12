/**
 * @file Chat business logic: 1-on-1 & group creation, cursor-paginated history, and member management.
 */
const mongoose = require('mongoose');
const User = require('../models/User');
const Chat = require('../models/Chat');
const Message = require('../models/Message');
const { isValidObjectId } = require('../repositories/userRepository');
const { hydrateMessages, insertSystemMessage } = require('../repositories/messageRepository');
const { getChatSummaryForUser, isChatMember } = require('../repositories/chatRepository');
const { normalizePhone, pickAvatarColor } = require('../utils/phone');
const { AppError } = require('../utils/errors');

/** Lists all chats for `userId` sorted by most recent activity (`updatedAt DESC`). */
async function listUserChats(userId, isUserOnline) {
  const chatDocs = await Chat.find({ 'members.userId': userId })
    .select('_id')
    .sort({ updatedAt: -1, _id: -1 })
    .lean();

  const summaries = await Promise.all(
    chatDocs.map((c) => getChatSummaryForUser(String(c._id), userId, isUserOnline))
  );
  return summaries.filter(Boolean);
}

/**
 * Finds or creates a 1-on-1 chat using sorted `directKey` (`minId:maxId`) to prevent duplicates,
 * and joins both users' active sockets into the room.
 */
async function createOrGetDirectChat(meId, { targetUserId, phone }, io, isUserOnline) {
  let targetUser = null;
  if (targetUserId != null) {
    const tid = String(targetUserId);
    if (isValidObjectId(tid)) targetUser = await User.findById(tid).lean();
  } else if (phone) {
    const normalized = normalizePhone(phone);
    if (normalized) targetUser = await User.findOne({ phone: normalized }).lean();
  }

  if (!targetUser) {
    throw new AppError(
      'Target user not found. Make sure they have registered on MiniWhatsApp.',
      404,
      'USER_NOT_FOUND'
    );
  }

  const targetId = String(targetUser._id);
  if (targetId === meId) {
    throw new AppError('Cannot start a direct chat with yourself.', 400, 'INVALID_TARGET');
  }

  const directKey = [meId, targetId].sort().join(':');
  const existing = await Chat.findOne({ directKey }).select('_id').lean();
  let chatId;
  let created = false;

  if (existing) {
    chatId = String(existing._id);
  } else {
    const now = Date.now();
    const newChat = await Chat.create({
      type: 'direct',
      createdBy: meId,
      directKey,
      members: [
        { userId: meId, role: 'member', joinedAt: now },
        { userId: targetId, role: 'member', joinedAt: now },
      ],
      createdAt: now,
      updatedAt: now,
    });
    chatId = String(newChat._id);
    created = true;
  }

  if (io) {
    io.in(`user:${meId}`).socketsJoin(`chat:${chatId}`);
    io.in(`user:${targetId}`).socketsJoin(`chat:${chatId}`);
    if (created) {
      const [summaryMe, summaryTarget] = await Promise.all([
        getChatSummaryForUser(chatId, meId, isUserOnline),
        getChatSummaryForUser(chatId, targetId, isUserOnline),
      ]);
      io.to(`user:${meId}`).emit('chat:created', { chat: summaryMe });
      io.to(`user:${targetId}`).emit('chat:created', { chat: summaryTarget });
    }
  }

  return {
    chat: await getChatSummaryForUser(chatId, meId, isUserOnline),
    created,
  };
}

/** Creates a group chat with creator as admin, logs system activity messages, and notifies members. */
async function createGroupChat(meUser, { name: rawName, description: rawDesc, memberIds }, io, isUserOnline) {
  const meId = meUser.id;
  const name = typeof rawName === 'string' ? rawName.trim() : '';
  const description = typeof rawDesc === 'string' ? rawDesc.trim() : '';
  const rawIds = Array.isArray(memberIds) ? memberIds : [];

  if (!name) throw new AppError('Group name is required.', 400, 'INVALID_NAME');

  const uniqueOtherIds = [
    ...new Set(rawIds.map(String).filter((id) => isValidObjectId(id) && id !== meId)),
  ];
  if (uniqueOtherIds.length === 0) {
    throw new AppError('Select at least one member to create a group.', 400, 'NO_MEMBERS');
  }

  const validUsers = await User.find({ _id: { $in: uniqueOtherIds } }).select('_id name').lean();
  if (validUsers.length === 0) {
    throw new AppError('No valid members selected.', 400, 'NO_MEMBERS');
  }

  const validOtherIds = validUsers.map((u) => String(u._id));
  const now = Date.now();

  const newChat = await Chat.create({
    type: 'group',
    name: name.slice(0, 80),
    description: description.slice(0, 200),
    avatarColor: pickAvatarColor(`group-${name}-${now}`),
    createdBy: meId,
    members: [
      { userId: meId, role: 'admin', joinedAt: now },
      ...validOtherIds.map((uid) => ({ userId: uid, role: 'member', joinedAt: now })),
    ],
    createdAt: now,
    updatedAt: now,
  });

  const chatId = String(newChat._id);
  await insertSystemMessage(chatId, meId, `${meUser.name} created group "${name.slice(0, 80)}"`, now);
  await insertSystemMessage(
    chatId,
    meId,
    `${meUser.name} added ${validUsers.map((u) => u.name).join(', ')}`,
    now + 1
  );

  if (io) {
    for (const uid of [meId, ...validOtherIds]) {
      io.in(`user:${uid}`).socketsJoin(`chat:${chatId}`);
      io.to(`user:${uid}`).emit('chat:created', {
        chat: await getChatSummaryForUser(chatId, uid, isUserOnline),
      });
    }
  }

  return getChatSummaryForUser(chatId, meId, isUserOnline);
}

/**
 * Fetches cursor-paginated chat history (`limit + 1` lookahead determines `hasMore` for lazy loading).
 */
async function getChatMessages(chatId, meId, { limit: rawLimit, beforeId: rawBeforeId }) {
  if (!isValidObjectId(chatId)) throw new AppError('Invalid chat ID.', 400, 'INVALID_CHAT_ID');
  if (!(await isChatMember(chatId, meId))) {
    throw new AppError('You are not a member of this chat.', 403, 'FORBIDDEN');
  }

  const limit = Math.min(Math.max(Number(rawLimit) || 30, 1), 100);
  const beforeId = rawBeforeId !== undefined ? String(rawBeforeId) : null;
  if (beforeId !== null && !isValidObjectId(beforeId)) {
    throw new AppError('Invalid beforeId cursor.', 400, 'INVALID_CURSOR');
  }

  const query = { chatId };
  if (beforeId) query._id = { $lt: new mongoose.Types.ObjectId(beforeId) };

  const descDocs = await Message.find(query).sort({ createdAt: -1, _id: -1 }).limit(limit + 1).lean();
  const hasMore = descDocs.length > limit;
  const pageDocs = (hasMore ? descDocs.slice(0, limit) : descDocs).reverse();

  return {
    messages: await hydrateMessages(pageDocs),
    hasMore,
  };
}

/** Adds new members to a group chat, emits system activity message, and joins their sockets. */
async function addGroupMembers(chatId, meUser, rawUserIds, io, isUserOnline) {
  if (!isValidObjectId(chatId)) throw new AppError('Invalid chat ID.', 400, 'INVALID_CHAT_ID');
  const meId = meUser.id;

  const chatDoc = await Chat.findById(chatId).lean();
  if (!chatDoc || chatDoc.type !== 'group') {
    throw new AppError('Group chat not found.', 404, 'NOT_FOUND');
  }

  const existingSet = new Set((chatDoc.members || []).map((m) => String(m.userId)));
  if (!existingSet.has(meId)) {
    throw new AppError('Only group members can add participants.', 403, 'FORBIDDEN');
  }

  const candidateIds = [...new Set((Array.isArray(rawUserIds) ? rawUserIds : []).map(String).filter(isValidObjectId))];
  if (candidateIds.length === 0) throw new AppError('No users provided.', 400, 'INVALID_INPUT');

  const newIds = candidateIds.filter((id) => !existingSet.has(id));
  if (newIds.length === 0) return getChatSummaryForUser(chatId, meId, isUserOnline);

  const validUsers = await User.find({ _id: { $in: newIds } }).select('_id name').lean();
  const validNewIds = validUsers.map((u) => String(u._id));
  const now = Date.now();

  if (validNewIds.length > 0) {
    await Chat.updateOne(
      { _id: chatId },
      {
        $push: { members: { $each: validNewIds.map((uid) => ({ userId: uid, role: 'member', joinedAt: now })) } },
        $set: { updatedAt: now },
      }
    );
  }

  const sysMsg = validNewIds.length > 0
    ? await insertSystemMessage(
        chatId,
        meId,
        `${meUser.name} added ${validUsers.map((u) => u.name).join(', ')} to the group`,
        now
      )
    : null;

  const updatedDoc = await Chat.findById(chatId).select('members').lean();
  const allMembers = (updatedDoc?.members || []).map((m) => String(m.userId));

  if (io) {
    for (const uid of validNewIds) {
      io.in(`user:${uid}`).socketsJoin(`chat:${chatId}`);
      io.to(`user:${uid}`).emit('chat:created', {
        chat: await getChatSummaryForUser(chatId, uid, isUserOnline),
      });
    }
    for (const uid of allMembers) {
      if (!validNewIds.includes(uid)) {
        if (sysMsg) io.to(`user:${uid}`).emit('message:new', { message: sysMsg });
        io.to(`user:${uid}`).emit('chat:updated', {
          chat: await getChatSummaryForUser(chatId, uid, isUserOnline),
        });
      }
    }
  }

  return getChatSummaryForUser(chatId, meId, isUserOnline);
}

/** Removes a member from a group (self-leave or admin kick) and broadcasts the activity message. */
async function removeGroupMember(chatId, targetUserId, meUser, io, isUserOnline) {
  if (!isValidObjectId(chatId) || !isValidObjectId(targetUserId)) {
    throw new AppError('Invalid chat or user ID.', 400, 'INVALID_ID');
  }
  const meId = meUser.id;

  const chatDoc = await Chat.findById(chatId).lean();
  if (!chatDoc || chatDoc.type !== 'group') throw new AppError('Group chat not found.', 404, 'NOT_FOUND');

  const myMembership = (chatDoc.members || []).find((m) => String(m.userId) === meId);
  if (!myMembership) throw new AppError('You are not a member of this group.', 403, 'FORBIDDEN');
  if (targetUserId !== meId && myMembership.role !== 'admin') {
    throw new AppError('Only group admins can remove other members.', 403, 'FORBIDDEN');
  }

  const targetUser = await User.findById(targetUserId).select('_id name').lean();
  const targetName = targetUser ? targetUser.name : 'A member';

  await Chat.updateOne(
    { _id: chatId },
    { $pull: { members: { userId: new mongoose.Types.ObjectId(targetUserId) } } }
  );

  const activityText = targetUserId === meId
    ? `${targetName} left the group`
    : `${meUser.name} removed ${targetName}`;
  const sysMsg = await insertSystemMessage(chatId, meId, activityText);

  if (io) {
    io.in(`user:${targetUserId}`).socketsLeave(`chat:${chatId}`);
    io.to(`user:${targetUserId}`).emit('chat:removed', { chatId });

    const updatedDoc = await Chat.findById(chatId).select('members').lean();
    for (const m of updatedDoc?.members || []) {
      const uid = String(m.userId);
      io.to(`user:${uid}`).emit('message:new', { message: sysMsg });
      io.to(`user:${uid}`).emit('chat:updated', {
        chat: await getChatSummaryForUser(chatId, uid, isUserOnline),
      });
    }
  }

  return { success: true, chatId, removedUserId: targetUserId };
}

module.exports = {
  listUserChats,
  createOrGetDirectChat,
  createGroupChat,
  getChatMessages,
  addGroupMembers,
  removeGroupMember,
};
