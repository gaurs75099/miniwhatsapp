/**
 * @file Topic-wise ChatGPT-style Interview Question & Answer resolver.
 * Combines curated Frontend & Backend topic banks with live Web Search dynamic synthesis
 * so asking for interview questions on ANY technology outputs structured Topics -> Q -> Answer format.
 */
const { FRONTEND_QA_TOPICS } = require('./interviewQaFrontend');
const { BACKEND_QA_TOPICS } = require('./interviewQaBackend');
const { searchWebKnowledge } = require('./webSearchService');

// Order combined banks cleanly so specific technologies match accurately
const ALL_TOPIC_BANKS = [...FRONTEND_QA_TOPICS, ...BACKEND_QA_TOPICS];

const INTERVIEW_REQUEST_RE = /\b(interview|interv|viva|q\s*&\s*a|qa|questions?|sawal|jawab|mcq)\b/i;
const PERSONAL_CV_ONLY_RE = /\b(my\s*cv|my\s*resume|from\s*my\s*cv|from\s*cv|cv\s*se|resume\s*se|my\s*project)\b/i;

/** Returns true when the user is explicitly asking for interview questions / Q&A. */
function isInterviewQuestionRequest(prompt) {
  return INTERVIEW_REQUEST_RE.test(String(prompt || ''));
}

/** Finds a matching curated topic entry using regex aliases. */
function matchTopicEntry(prompt) {
  const text = String(prompt || '');
  for (const entry of ALL_TOPIC_BANKS) {
    if (entry.aliases.some((re) => re.test(text))) {
      return entry;
    }
  }
  return null;
}

/**
 * Strips interview/question filler phrases to isolate an uncatalogued topic name
 * (e.g., "Flutter interview questions" -> "Flutter").
 */
function extractCustomTopicName(prompt) {
  const cleaned = String(prompt || '')
    .replace(
      /\b(bhai|bro|sir|please|pls|give|me|all|top|best|most|asked|important|common|latest|interview|interv|viva|questions?|answers?|q\s*&\s*a|qa|topic|topics|wise|topic-wise|related|se|ke|ki|ka|ko|jitne|bhi|bante|hai|hain|ho|do|de|dega|batao|bata|for|on|of|in|about|the|and|with|us|hisab)\b/gi,
      ' '
    )
    .replace(/[?!.,:;-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (!cleaned || cleaned.length < 2) return '';
  return cleaned
    .split(' ')
    .slice(0, 4)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/** Formats a curated multi-section bank entry into ChatGPT-style Topic -> Q -> Answer Markdown. */
function formatTopicWiseQa(entry) {
  const lines = [`## ${entry.title} — Interview Questions & Answers (Topic-Wise)\n`];
  let qNum = 1;

  entry.sections.forEach((section, sIdx) => {
    lines.push(`### ${sIdx + 1}. ${section.topic}`);
    for (const item of section.items) {
      lines.push(`**Q${qNum}. ${item.q}**`);
      lines.push(`**Answer:** ${item.a}`);
      if (item.code) {
        lines.push('```js\n' + item.code + '\n```');
      }
      lines.push('');
      qNum += 1;
    }
  });

  lines.push(
    `*Tip: Kisi bhi aur topic ke liye likho (jaise \`Node.js interview questions\` ya \`SQL interview questions\`), ya apna CV attach karke personalized questions pucho!*`
  );
  return lines.join('\n').trim();
}

/**
 * Synthesizes a structured Topic-Wise Q&A guide for uncatalogued technologies
 * (e.g., Flutter, Angular, Go, GraphQL) enriched with live Web Search context.
 */
function buildDynamicTopicQa(topicName, webResult) {
  const lines = [`## ${topicName} — Interview Questions & Answers (Topic-Wise)\n`];

  let overviewSnippet = '';
  let sourceLine = '';
  if (webResult && webResult.reply) {
    const rawLines = webResult.reply.split('\n').filter((l) => l.trim());
    const bodyLines = rawLines.filter(
      (l) => !l.startsWith('**Sources:') && !l.startsWith('- Wikipedia:') && !l.startsWith('- DuckDuckGo') && !l.startsWith('**' + topicName)
    );
    overviewSnippet = bodyLines.slice(0, 2).join(' ').replace(/\s+/g, ' ').trim();
    const srcMatch = webResult.reply.match(/https?:\/\/\S+/);
    if (srcMatch) sourceLine = srcMatch[0];
  }

  const coreAnswer = overviewSnippet
    ? `${overviewSnippet} In interviews, highlight its core execution model, primary use-cases, and why teams choose ${topicName} over alternatives.`
    : `${topicName} solves specific domain problems cleanly. Explain its core architecture, main building blocks, and a real project scenario where you applied it.`;

  lines.push('### 1. Core Fundamentals');
  lines.push(`**Q1. What is ${topicName} and what core problem does it solve?**`);
  lines.push(`**Answer:** ${coreAnswer}\n`);

  lines.push(`**Q2. Explain the key architecture & lifecycle flow in ${topicName}.**`);
  lines.push(
    `**Answer:** Walk the interviewer step-by-step from initialization/input -> internal processing -> state/data updates -> cleanup or output, emphasizing real trade-offs.\n`
  );

  lines.push('### 2. Data, State & Error Handling');
  lines.push(`**Q3. How do you manage state/data flow and prevent common bugs in ${topicName}?**`);
  lines.push(
    `**Answer:** Keep state minimal and predictable, validate inputs at boundaries, cancel stale async operations cleanly, and centralize error handling so failures surface gracefully.\n`
  );

  lines.push(`**Q4. Describe the toughest bug you fixed while working with ${topicName}.**`);
  lines.push(
    `**Answer:** Use the STAR structure: exact symptom -> root cause (race condition, memory leak, config mismatch) -> fix applied -> measurable improvement.\n`
  );

  lines.push('### 3. Performance, Security & Production Best Practices');
  lines.push(`**Q5. How do you optimize performance and scalability in a ${topicName} application?**`);
  lines.push(
    `**Answer:** Profile bottlenecks before guessing, cache hot paths, minimize unnecessary work/renders/queries, use lazy loading/pagination, and monitor production latency.\n`
  );

  lines.push(`**Q6. What testing and security checks are essential before shipping ${topicName} to production?**`);
  lines.push(
    `**Answer:** Automated unit + integration tests on critical flows, strict auth/input sanitization, environment-based secrets (never hardcoded), and health/error telemetry.`
  );

  if (sourceLine) {
    lines.push(`\n**Reference Source:** ${sourceLine}`);
  }

  return lines.join('\n').trim();
}

/**
 * Resolves topic-wise interview Q&A queries before generic ML classification.
 * Returns `null` when prompt is not asking for interview Q&A or targets the user's attached CV.
 */
async function resolveTopicInterviewQa(prompt, signal) {
  if (!isInterviewQuestionRequest(prompt)) return null;

  // Match explicit technology topics first (e.g., React, Node.js, MongoDB, SQL, Docker)
  const matched = matchTopicEntry(prompt);
  if (matched) {
    return {
      reply: formatTopicWiseQa(matched),
      engine: 'interview-qa',
      intent: `interview_qa_${matched.key}`,
      confidence: 1,
    };
  }

  // Defer "prepare interview questions from my CV" to resumePrepEngine
  if (PERSONAL_CV_ONLY_RE.test(prompt)) return null;

  // Extract custom technology name and enrich via live Web Search
  const customTopic = extractCustomTopicName(prompt);
  if (!customTopic) return null;

  let webResult = null;
  try {
    webResult = await searchWebKnowledge(customTopic, signal);
  } catch (err) {
    if (signal && signal.aborted) throw err;
  }

  return {
    reply: buildDynamicTopicQa(customTopic, webResult),
    engine: 'interview-qa',
    intent: 'dynamic_interview_qa',
    confidence: null,
  };
}

module.exports = {
  isInterviewQuestionRequest,
  resolveTopicInterviewQa,
};
