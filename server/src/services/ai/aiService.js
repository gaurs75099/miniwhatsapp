/**
 * @file Hybrid AI/ML service orchestrating MongoDB history, CV/Resume persistence & interview prep,
 * Cloud LLMs, Local ML/Math solvers, live Web Knowledge Search, and SSE streaming.
 */
const AiMessage = require('../../models/AiMessage');
const UserResume = require('../../models/UserResume');
const { AppError } = require('../../utils/errors');
const { trySolveMath } = require('./mathSolver');
const { classifyDoubt } = require('./tfidfClassifier');
const { getConfiguredProvider, askCloudLlm, streamCloudLlm } = require('./llmProvider');
const { searchWebKnowledge } = require('./webSearchService');
const { resolveTopicInterviewQa } = require('./interviewQaService');
const { extractResumeText, analyzeResumeText } = require('./resumeParser');
const {
  detectResumeIntent,
  formatResumeUploadSummary,
  generateResumeResponse,
} = require('./resumePrepEngine');

function formatAiMessage(doc) {
  return {
    id: String(doc._id),
    userId: String(doc.userId),
    role: doc.role,
    content: doc.content,
    engine: doc.engine || null,
    intent: doc.intent || null,
    confidence: doc.confidence != null ? Number(doc.confidence) : null,
    createdAt: Number(doc.createdAt),
  };
}

/** Strips large rawText field when returning CV metadata & analysis to the frontend. */
function formatResume(doc) {
  if (!doc) return null;
  return {
    id: String(doc._id),
    fileName: doc.fileName,
    mimeType: doc.mimeType || '',
    fileSize: Number(doc.fileSize || 0),
    analysis: doc.analysis || {},
    uploadedAt: Number(doc.uploadedAt),
  };
}

/** Abort-aware sleep used to pace streamed chunks smoothly over SSE. */
function delay(ms, signal) {
  return new Promise((resolve) => {
    if (signal && signal.aborted) return resolve();
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    function onAbort() {
      clearTimeout(timer);
      resolve();
    }
    if (signal) signal.addEventListener('abort', onAbort, { once: true });
  });
}

function validatePrompt(rawPrompt) {
  const prompt = typeof rawPrompt === 'string' ? rawPrompt.trim() : '';
  if (!prompt) {
    throw new AppError('Please type a question or doubt for MiniAI.', 400, 'INVALID_PROMPT');
  }
  if (prompt.length > 2000) {
    throw new AppError('Prompt is too long (max 2000 characters).', 400, 'PROMPT_TOO_LONG');
  }
  return prompt;
}

/** Returns the active primary provider identifier (`'gemini' | 'openai' | 'local-ml'`). */
function getActiveProvider() {
  return getConfiguredProvider();
}

/** Fetches persisted MiniAI messages and the user's attached CV metadata (if any). */
async function getHistory(userId) {
  const [docs, resumeDoc] = await Promise.all([
    AiMessage.find({ userId }).sort({ createdAt: 1, _id: 1 }).limit(100).lean(),
    UserResume.findOne({ userId }).lean(),
  ]);
  return {
    provider: getActiveProvider(),
    resume: formatResume(resumeDoc),
    messages: docs.map(formatAiMessage),
  };
}

/** Returns the user's attached CV metadata & analysis (`null` if none attached). */
async function getResume(userId) {
  const doc = await UserResume.findOne({ userId }).lean();
  return { resume: formatResume(doc) };
}

/** Parses an uploaded CV file, saves it in MongoDB, and posts a MiniAI analysis summary bubble. */
async function uploadResume(userId, file) {
  const rawText = await extractResumeText(file);
  const analysis = analyzeResumeText(rawText);
  const uploadedAt = Date.now();

  const resumeDoc = await UserResume.findOneAndUpdate(
    { userId },
    {
      $set: {
        userId,
        fileName: file.originalname || 'resume.txt',
        mimeType: file.mimetype || '',
        fileSize: file.size || file.buffer.length,
        rawText,
        analysis,
        uploadedAt,
      },
    },
    { upsert: true, returnDocument: 'after' }
  ).lean();

  const summaryText = formatResumeUploadSummary(resumeDoc);
  const botDoc = await AiMessage.create({
    userId,
    role: 'assistant',
    content: summaryText,
    engine: 'cv-prep',
    intent: 'resume_uploaded',
    confidence: 1,
    createdAt: Date.now(),
  });

  return {
    resume: formatResume(resumeDoc),
    summaryMessage: formatAiMessage(botDoc),
  };
}

/** Removes the user's attached CV from MongoDB. */
async function deleteResume(userId) {
  await UserResume.deleteOne({ userId });
  return { success: true };
}

/**
 * Resolves a prompt using our 6-tier Hybrid Engine (when Cloud LLM is off or unavailable):
 *   1. Deterministic Math Solver (`local-ml`)
 *   2. Topic-Wise Interview Q&A (`interview-qa`) for technology interview question requests
 *   3. Personalized CV/Interview Prep (`cv-prep`) when resume is attached & prompt targets CV/prep
 *   4. TF-IDF Cosine ML Classifier (`local-ml`) for core tech & MiniWhatsApp KB matches
 *   5. Live Public Web Search (`web-search`: Wikipedia + DuckDuckGo + StackOverflow) for ANY open question
 *   6. Graceful offline fallback if network/APIs are unreachable
 */
async function resolveHybridAnswer(prompt, resumeDoc, signal) {
  const mathReply = trySolveMath(prompt);
  if (mathReply) {
    return { reply: mathReply, engine: 'local-ml', intent: 'math_solver', confidence: 1 };
  }

  const topicQa = await resolveTopicInterviewQa(prompt, signal);
  if (topicQa) {
    return topicQa;
  }

  if (resumeDoc && detectResumeIntent(prompt)) {
    return generateResumeResponse(prompt, resumeDoc);
  }

  if (!resumeDoc && /\b(my cv|my resume|analyze cv|review cv|ats score)\b/i.test(prompt)) {
    return {
      reply:
        'Abhi koi CV attach nahi hai. Composer ke left side mein **Paperclip icon** par click karke apna CV (`.pdf`, `.docx`, `.txt`, ya `.md`) upload karo — main turant skills extract karke personalized interview questions aur ATS tips dunga!',
      engine: 'cv-prep',
      intent: 'resume_missing',
      confidence: 1,
    };
  }

  const mlMatch = classifyDoubt(prompt);
  if (mlMatch) {
    return {
      reply: mlMatch.reply,
      engine: 'local-ml',
      intent: mlMatch.intent,
      confidence: mlMatch.confidence,
    };
  }

  try {
    const webResult = await searchWebKnowledge(prompt, signal);
    if (webResult) return webResult;
  } catch (err) {
    if (signal && signal.aborted) throw err;
    console.warn('[MiniAI] Live web search lookup failed:', err.message);
  }

  return {
    reply:
      'Is query par abhi Web Search aur Local Knowledge Base se direct result nahi mil paya (shayad spelling typo ya temporary network issue ho).\n\n' +
      '**Try yeh karein:**\n' +
      '- Thoda clear keyword likhein (jaise `"Docker container"`, `"JWT authentication"`, ya `"18% of 2500"`)\n' +
      '- Ya **Paperclip icon** se apna **CV attach** karein personalized interview preparation ke liye.',
    engine: 'local-ml',
    intent: 'fallback',
    confidence: 0,
  };
}

/**
 * Processes a user doubt (non-streaming), persists both messages in MongoDB, and returns them.
 */
async function askAssistant(userId, rawPrompt) {
  const prompt = validatePrompt(rawPrompt);
  const [recentDocs, resumeDoc] = await Promise.all([
    AiMessage.find({ userId }).sort({ createdAt: -1, _id: -1 }).limit(8).lean(),
    UserResume.findOne({ userId }).lean(),
  ]);
  const contextHistory = recentDocs.reverse();

  const userNow = Date.now();
  const userDoc = await AiMessage.create({ userId, role: 'user', content: prompt, createdAt: userNow });

  let answer = null;
  if (getConfiguredProvider() !== 'local-ml') {
    try {
      const cloudRes = await askCloudLlm(contextHistory, prompt, resumeDoc);
      answer = { reply: cloudRes.reply, engine: cloudRes.engine, intent: 'cloud_llm', confidence: null };
    } catch (err) {
      console.warn('[MiniAI] Cloud LLM unavailable, falling back to Hybrid Web/ML:', err.message);
    }
  }

  if (!answer) {
    answer = await resolveHybridAnswer(prompt, resumeDoc, null);
  }

  const botDoc = await AiMessage.create({
    userId,
    role: 'assistant',
    content: answer.reply,
    engine: answer.engine,
    intent: answer.intent,
    confidence: answer.confidence,
    createdAt: Math.max(Date.now(), userNow + 1),
  });

  return {
    provider: getActiveProvider(),
    userMessage: formatAiMessage(userDoc),
    assistantMessage: formatAiMessage(botDoc),
  };
}

/**
 * Streams an AI reply chunk-by-chunk (Cloud LLM SSE or paced Hybrid CV/ML/Web-Search chunks),
 * persists the final reply in MongoDB, and invokes `onUserMessage` / `onChunk`.
 */
async function streamAssistant(userId, rawPrompt, { onUserMessage, onChunk, signal }) {
  const prompt = validatePrompt(rawPrompt);
  const [recentDocs, resumeDoc] = await Promise.all([
    AiMessage.find({ userId }).sort({ createdAt: -1, _id: -1 }).limit(8).lean(),
    UserResume.findOne({ userId }).lean(),
  ]);
  const contextHistory = recentDocs.reverse();

  const userNow = Date.now();
  const userDoc = await AiMessage.create({ userId, role: 'user', content: prompt, createdAt: userNow });
  const userMessage = formatAiMessage(userDoc);
  if (typeof onUserMessage === 'function') onUserMessage(userMessage);

  let answer = null;
  let streamedText = '';

  if (getConfiguredProvider() !== 'local-ml') {
    try {
      const cloudRes = await streamCloudLlm(
        contextHistory,
        prompt,
        (delta, engine) => {
          streamedText += delta;
          if (typeof onChunk === 'function') onChunk({ delta, engine });
        },
        signal,
        resumeDoc
      );
      answer = { reply: cloudRes.reply, engine: cloudRes.engine, intent: 'cloud_llm', confidence: null };
    } catch (err) {
      if (signal && signal.aborted) {
        answer = streamedText
          ? { reply: streamedText, engine: getConfiguredProvider(), intent: 'cloud_llm', confidence: null }
          : null;
      } else {
        console.warn('[MiniAI] Cloud LLM stream failed, falling back to Hybrid Web/ML:', err.message);
      }
    }
  }

  if (!answer && !(signal && signal.aborted)) {
    const resolved = await resolveHybridAnswer(prompt, resumeDoc, signal);
    const tokens = resolved.reply.match(/\S+\s*|\n+/g) || [resolved.reply];
    // Pace smoothly like ChatGPT: 1 token for short answers, 3 tokens grouped for long Q&A guides
    const batchSize = tokens.length > 140 ? 3 : 1;
    const paceMs = tokens.length > 140 ? 15 : 22;
    let emitted = '';

    for (let i = 0; i < tokens.length; i += batchSize) {
      if (signal && signal.aborted) break;
      const chunk = tokens.slice(i, i + batchSize).join('');
      emitted += chunk;
      if (typeof onChunk === 'function') onChunk({ delta: chunk, engine: resolved.engine });
      await delay(paceMs, signal);
    }

    answer = {
      reply: emitted || resolved.reply,
      engine: resolved.engine,
      intent: resolved.intent,
      confidence: resolved.confidence,
    };
  }

  let assistantMessage = null;
  if (answer && answer.reply) {
    const botDoc = await AiMessage.create({
      userId,
      role: 'assistant',
      content: answer.reply,
      engine: answer.engine,
      intent: answer.intent,
      confidence: answer.confidence,
      createdAt: Math.max(Date.now(), userNow + 1),
    });
    assistantMessage = formatAiMessage(botDoc);
  }

  return {
    provider: getActiveProvider(),
    userMessage,
    assistantMessage,
  };
}

/** Clears all persisted MiniAI messages for the authenticated user. */
async function clearHistory(userId) {
  await AiMessage.deleteMany({ userId });
  return { success: true };
}

module.exports = {
  validatePrompt,
  getActiveProvider,
  getHistory,
  getResume,
  uploadResume,
  deleteResume,
  askAssistant,
  streamAssistant,
  clearHistory,
};
