/**
 * @file Route definitions for `/api/chats` (chat list, 1-on-1/group creation, messages, membership).
 */
const express = require('express');
const { createChatController } = require('../controllers/chatController');

function createChatsRouter(requireAuth, io, isUserOnline) {
  const router = express.Router();
  const controller = createChatController(io, isUserOnline);

  router.get('/', requireAuth, controller.listChats);
  router.post('/direct', requireAuth, controller.createDirectChat);
  router.post('/group', requireAuth, controller.createGroupChat);
  router.get('/:chatId/messages', requireAuth, controller.getMessages);
  router.post('/:chatId/members', requireAuth, controller.addMembers);
  router.delete('/:chatId/members/:userId', requireAuth, controller.removeMember);

  return router;
}

module.exports = { createChatsRouter };
