/**
 * @file Thin Express HTTP controllers for `/api/chats` endpoints.
 */
const chatService = require('../services/chatService');
const { asyncHandler } = require('../utils/errors');

function createChatController(io, isUserOnline) {
  return {
    listChats: asyncHandler(async (req, res) => {
      const chats = await chatService.listUserChats(req.user.id, isUserOnline);
      res.json({ chats });
    }),

    createDirectChat: asyncHandler(async (req, res) => {
      const { chat, created } = await chatService.createOrGetDirectChat(
        req.user.id,
        req.body || {},
        io,
        isUserOnline
      );
      res.status(created ? 201 : 200).json({ chat, created });
    }),

    createGroupChat: asyncHandler(async (req, res) => {
      const chat = await chatService.createGroupChat(req.user, req.body || {}, io, isUserOnline);
      res.status(201).json({ chat });
    }),

    getMessages: asyncHandler(async (req, res) => {
      const result = await chatService.getChatMessages(
        String(req.params.chatId),
        req.user.id,
        req.query
      );
      res.json(result);
    }),

    addMembers: asyncHandler(async (req, res) => {
      const chat = await chatService.addGroupMembers(
        String(req.params.chatId),
        req.user,
        req.body && req.body.userIds,
        io,
        isUserOnline
      );
      res.json({ chat });
    }),

    removeMember: asyncHandler(async (req, res) => {
      const result = await chatService.removeGroupMember(
        String(req.params.chatId),
        String(req.params.userId),
        req.user,
        io,
        isUserOnline
      );
      res.json(result);
    }),
  };
}

module.exports = { createChatController };
