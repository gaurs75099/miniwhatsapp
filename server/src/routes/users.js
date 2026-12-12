/**
 * @file Route definitions for `/api/users` (user directory search).
 */
const express = require('express');
const { createUserController } = require('../controllers/userController');

function createUsersRouter(requireAuth, isUserOnline) {
  const router = express.Router();
  const controller = createUserController(isUserOnline);

  router.get('/', requireAuth, controller.listUsers);

  return router;
}

module.exports = { createUsersRouter };
