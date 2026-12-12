/**
 * @file Express HTTP controllers for the MiniAI chatbot endpoints (`/api/ai`), including SSE streaming.
 */
const aiService = require('../services/ai/aiService');
const { asyncHandler } = require('../utils/errors');

function createAiController() {
  return {
    getMessages: asyncHandler(async (req, res) => {
      const result = await aiService.getHistory(req.user.id);
      res.json(result);
    }),

    ask: asyncHandler(async (req, res) => {
      const result = await aiService.askAssistant(req.user.id, req.body && req.body.prompt);
      res.status(201).json(result);
    }),

    /** Streams AI responses chunk-by-chunk using Server-Sent Events (`text/event-stream`). */
    streamAsk: async (req, res, next) => {
      try {
        // Validate prompt BEFORE flushing SSE headers so invalid input returns clean 400 JSON
        const prompt = aiService.validatePrompt(req.body && req.body.prompt);

        res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
        res.setHeader('Cache-Control', 'no-cache, no-transform');
        res.setHeader('Connection', 'keep-alive');
        res.setHeader('X-Accel-Buffering', 'no');
        res.flushHeaders();

        const abortController = new AbortController();
        // Watch `res` close (not `req` close, which fires when body finishes reading)
        res.on('close', () => {
          if (!res.writableEnded) abortController.abort();
        });

        const sendEvent = (eventName, payload) => {
          if (res.writableEnded) return;
          res.write(`event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`);
        };

        const result = await aiService.streamAssistant(req.user.id, prompt, {
          signal: abortController.signal,
          onUserMessage: (userMessage) => sendEvent('user_message', { userMessage }),
          onChunk: ({ delta, engine }) => sendEvent('chunk', { delta, engine }),
        });

        if (!abortController.signal.aborted) {
          sendEvent('done', result);
        }
        res.end();
      } catch (err) {
        if (!res.headersSent) return next(err);
        if (!res.writableEnded) {
          res.write(`event: error\ndata: ${JSON.stringify({ error: err.message || 'Stream failed' })}\n\n`);
          res.end();
        }
      }
    },

    clearMessages: asyncHandler(async (req, res) => {
      const result = await aiService.clearHistory(req.user.id);
      res.json(result);
    }),

    getResume: asyncHandler(async (req, res) => {
      const result = await aiService.getResume(req.user.id);
      res.json(result);
    }),

    uploadResume: asyncHandler(async (req, res) => {
      const result = await aiService.uploadResume(req.user.id, req.file);
      res.status(201).json(result);
    }),

    deleteResume: asyncHandler(async (req, res) => {
      const result = await aiService.deleteResume(req.user.id);
      res.json(result);
    }),
  };
}

module.exports = { createAiController };
