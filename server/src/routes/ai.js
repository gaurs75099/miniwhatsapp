/**
 * @file Route definitions for `/api/ai` (MiniAI chatbot history, ask, SSE stream, clear, and CV upload/prep).
 */
const express = require('express');
const multer = require('multer');
const { createAiController } = require('../controllers/aiController');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024 },
});

function createAiRouter(requireAuth) {
  const router = express.Router();
  const controller = createAiController();

  router.get('/messages', requireAuth, controller.getMessages);
  router.post('/ask', requireAuth, controller.ask);
  router.post('/stream', requireAuth, controller.streamAsk);
  router.delete('/messages', requireAuth, controller.clearMessages);

  router.get('/resume', requireAuth, controller.getResume);
  router.post('/resume', requireAuth, upload.single('resume'), controller.uploadResume);
  router.delete('/resume', requireAuth, controller.deleteResume);

  return router;
}

module.exports = { createAiRouter };
