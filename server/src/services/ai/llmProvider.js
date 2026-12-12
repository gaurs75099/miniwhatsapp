/**
 * @file Optional Cloud LLM adapter supporting Google Gemini and OpenAI Chat Completions APIs
 * (both standard JSON and Server-Sent Events streaming). Automatically skipped when API keys are absent.
 */
const config = require('../../config/env');

const BASE_SYSTEM_INSTRUCTION =
  'You are MiniAI, a friendly, ChatGPT-style AI doubt-solving assistant built inside MiniWhatsApp. Give clear, structured answers with short code snippets when helpful. Whenever asked for interview questions on a topic, always organize your reply cleanly by sub-topic (`### 1. Topic Name`) with numbered **Q1. ...** followed by **Answer:** .... Match the user language (English or Hinglish).';

/**
 * Builds the Cloud LLM system prompt, injecting the user's attached CV analysis and text snippet
 * whenever a resume is available so answers & mock interviews stay personalized.
 */
function buildSystemInstruction(resumeContext) {
  if (!resumeContext || !resumeContext.analysis) return BASE_SYSTEM_INSTRUCTION;

  const a = resumeContext.analysis;
  const snippet = String(resumeContext.rawText || '').slice(0, 3000);
  return (
    `${BASE_SYSTEM_INSTRUCTION}\n\n` +
    `The user has attached their CV (${resumeContext.fileName}). Use it whenever they ask for interview preparation, CV review, project questions, or career advice:\n` +
    `- Role Fit: ${a.roleHint || 'Software Developer'}\n` +
    `- Experience: ${a.experienceYears || 'Fresher'}\n` +
    `- Skills: ${(a.skills || []).join(', ') || 'Not listed'}\n` +
    `- Projects: ${(a.projects || []).join(' | ') || 'Not listed'}\n` +
    `- ATS Score: ${a.atsScore || 0}/100\n` +
    `CV Excerpt:\n${snippet}`
  );
}

/** Helper to read an upstream SSE response stream line-by-line and invoke `onJson(parsed)`. */
async function readUpstreamSse(body, onJson) {
  const reader = body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() || '';

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line.startsWith('data:')) continue;
      const payload = line.slice(5).trim();
      if (!payload || payload === '[DONE]') continue;
      try {
        onJson(JSON.parse(payload));
      } catch {
        // Ignore partial/malformed SSE frames
      }
    }
  }
}

/** Calls Google Gemini generateContent REST API (non-streaming). */
async function callGemini(history, prompt, resumeContext) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    config.GEMINI_MODEL
  )}:generateContent?key=${encodeURIComponent(config.GEMINI_API_KEY)}`;

  const contents = [
    ...history.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    { role: 'user', parts: [{ text: prompt }] },
  ];

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: buildSystemInstruction(resumeContext) }] },
      contents,
    }),
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) throw new Error(`Gemini API failed (${res.status})`);
  const data = await res.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) throw new Error('Gemini returned empty response');
  return { reply: text.trim(), engine: 'gemini' };
}

/** Streams tokens from Google Gemini `:streamGenerateContent?alt=sse`. */
async function streamGemini(history, prompt, onDelta, signal, resumeContext) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
    config.GEMINI_MODEL
  )}:streamGenerateContent?alt=sse&key=${encodeURIComponent(config.GEMINI_API_KEY)}`;

  const contents = [
    ...history.map((m) => ({
      role: m.role === 'assistant' ? 'model' : 'user',
      parts: [{ text: m.content }],
    })),
    { role: 'user', parts: [{ text: prompt }] },
  ];

  const timeoutSig = AbortSignal.timeout(25000);
  const combinedSignal = signal ? AbortSignal.any([signal, timeoutSig]) : timeoutSig;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: buildSystemInstruction(resumeContext) }] },
      contents,
    }),
    signal: combinedSignal,
  });

  if (!res.ok || !res.body) throw new Error(`Gemini stream failed (${res.status})`);

  let fullReply = '';
  await readUpstreamSse(res.body, (json) => {
    const delta = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (delta) {
      fullReply += delta;
      onDelta(delta, 'gemini');
    }
  });

  if (!fullReply) throw new Error('Gemini stream returned empty response');
  return { reply: fullReply.trim(), engine: 'gemini' };
}

/** Calls OpenAI Chat Completions REST API (non-streaming). */
async function callOpenAI(history, prompt, resumeContext) {
  const messages = [
    { role: 'system', content: buildSystemInstruction(resumeContext) },
    ...history.map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: prompt },
  ];

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({ model: config.OPENAI_MODEL, messages, temperature: 0.6 }),
    signal: AbortSignal.timeout(12000),
  });

  if (!res.ok) throw new Error(`OpenAI API failed (${res.status})`);
  const data = await res.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) throw new Error('OpenAI returned empty response');
  return { reply: text.trim(), engine: 'openai' };
}

/** Streams tokens from OpenAI Chat Completions API (`stream: true`). */
async function streamOpenAI(history, prompt, onDelta, signal, resumeContext) {
  const messages = [
    { role: 'system', content: buildSystemInstruction(resumeContext) },
    ...history.map((m) => ({ role: m.role, content: m.content })),
    { role: 'user', content: prompt },
  ];

  const timeoutSig = AbortSignal.timeout(25000);
  const combinedSignal = signal ? AbortSignal.any([signal, timeoutSig]) : timeoutSig;

  const res = await fetch('https://api.openai.com/v1/chat/completions', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${config.OPENAI_API_KEY}`,
    },
    body: JSON.stringify({
      model: config.OPENAI_MODEL,
      messages,
      temperature: 0.6,
      stream: true,
    }),
    signal: combinedSignal,
  });

  if (!res.ok || !res.body) throw new Error(`OpenAI stream failed (${res.status})`);

  let fullReply = '';
  await readUpstreamSse(res.body, (json) => {
    const delta = json?.choices?.[0]?.delta?.content;
    if (delta) {
      fullReply += delta;
      onDelta(delta, 'openai');
    }
  });

  if (!fullReply) throw new Error('OpenAI stream returned empty response');
  return { reply: fullReply.trim(), engine: 'openai' };
}

/** Returns whichever LLM provider is configured via `.env`, or `'local-ml'` by default. */
function getConfiguredProvider() {
  if (config.GEMINI_API_KEY) return 'gemini';
  if (config.OPENAI_API_KEY) return 'openai';
  return 'local-ml';
}

/** Dispatches a standard non-streaming prompt to the configured Cloud LLM provider. */
async function askCloudLlm(history, prompt, resumeContext = null) {
  if (config.GEMINI_API_KEY) return callGemini(history, prompt, resumeContext);
  if (config.OPENAI_API_KEY) return callOpenAI(history, prompt, resumeContext);
  return null;
}

/** Streams token deltas from the configured Cloud LLM provider. */
async function streamCloudLlm(history, prompt, onDelta, signal, resumeContext = null) {
  if (config.GEMINI_API_KEY) return streamGemini(history, prompt, onDelta, signal, resumeContext);
  if (config.OPENAI_API_KEY) return streamOpenAI(history, prompt, onDelta, signal, resumeContext);
  return null;
}

module.exports = {
  getConfiguredProvider,
  askCloudLlm,
  streamCloudLlm,
};
