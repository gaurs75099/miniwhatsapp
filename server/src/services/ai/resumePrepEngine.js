/**
 * @file Personalized CV/Resume Interview Preparation Engine.
 * Generates tailored ATS feedback, skill-specific technical Q&A, project deep-dive questions,
 * mock interview rounds, and answer coaching grounded in the user's parsed CV data.
 */

const SKILL_INTERVIEW_BANK = {
  React: [
    {
      q: 'How do you optimize re-renders in a large React application?',
      a: 'Keep state local, split context providers, memoize expensive derived values (`useMemo`) and stable callbacks (`useCallback`) paired with `React.memo`, virtualize long lists, and use `React.lazy` for code-splitting.',
    },
    {
      q: 'Explain `useEffect` cleanup and stale closure bugs.',
      a: 'Returning a cleanup function cancels timers, listeners, or subscriptions before the next effect or unmount. Always include all reactive dependencies or use functional state updates (`setState(prev => ...)`) to prevent stale closures.',
    },
  ],
  'Node.js': [
    {
      q: 'Explain the Node.js Event Loop phases and how non-blocking I/O works.',
      a: 'JavaScript executes on a single main thread while async I/O (network, filesystem via libuv) runs in OS/worker threads. Callbacks drain in phases (`timers -> poll -> check`) with `process.nextTick` and Promise microtasks running between phases.',
    },
    {
      q: 'How do you handle uncaught errors and backpressure in Node.js?',
      a: 'Use centralized Express error middleware + `asyncHandler`, stream large payloads with `pipeline()` instead of buffering in RAM, and attach graceful `SIGTERM` shutdown handlers.',
    },
  ],
  JavaScript: [
    {
      q: 'What is the difference between Microtasks and Macrotasks in JavaScript?',
      a: 'Microtasks (`Promise.then`, `queueMicrotask`) drain completely after every synchronous call stack frame BEFORE the next Macrotask (`setTimeout`, `setInterval`, UI render) executes.',
    },
    {
      q: 'Explain closures and prototypal inheritance with a real use case.',
      a: 'Closures retain lexical scope references after outer functions return (used in debounce, private counters, and hooks). Prototypes allow objects to delegate shared methods through `[[Prototype]]` chains.',
    },
  ],
  TypeScript: [
    {
      q: 'When should you use `interface` vs `type`, and what are discriminated unions?',
      a: '`interface` supports declaration merging and OOP extension; `type` handles unions, tuples, and mapped types. Discriminated unions use a shared literal tag (e.g., `status: "loading" | "success"`) for exhaustive type narrowing.',
    },
    {
      q: 'How do generics improve reusable API helpers?',
      a: 'Generics preserve type relationships between inputs and outputs (e.g., `apiRequest<T>(url): Promise<T>`) instead of losing safety with `any`.',
    },
  ],
  MongoDB: [
    {
      q: 'How do you design indexes and optimize slow MongoDB queries?',
      a: 'Use `explain("executionStats")` to eliminate `COLLSCAN`, follow the ESR rule (Equality, Sort, Range) for compound indexes, apply projections, and use cursor-based pagination (`_id < cursor`) instead of large `.skip()`.',
    },
    {
      q: 'When do you embed subdocuments vs reference another collection?',
      a: 'Embed bounded, tightly-coupled 1:few data read together; normalize with ObjectId references for unbounded 1:many growth (like messages in a chat) to stay well under the 16 MB BSON limit.',
    },
  ],
  Express: [
    {
      q: 'How does Express middleware execution order and 4-arg error handling work?',
      a: 'Middlewares run sequentially until `res.send()`/`next()` is called. Passing an error to `next(err)` skips normal routes and jumps directly to the `(err, req, res, next)` error middleware.',
    },
    {
      q: 'How do you structure a production Express API cleanly?',
      a: 'Separate `routes -> controllers -> services -> repositories -> models`, validate inputs early, apply Helmet/CORS/rate-limiting, and centralize operational `AppError` mapping.',
    },
  ],
  'Socket.IO': [
    {
      q: 'How do rooms, acknowledgements, and reconnection work in Socket.IO?',
      a: 'JWT auth runs in `io.use()` handshake middleware, sockets join chat rooms (`socket.join(chatId)`), critical emits use ack callbacks `(ack) => ...`, and reconnect triggers a pending sync/delivery sweep.',
    },
    {
      q: 'How do you scale Socket.IO across multiple Node.js instances?',
      a: 'Use the Redis Adapter (`@socket.io/redis-adapter`) to pub/sub room broadcasts across servers behind a sticky-session or WebSocket-only load balancer.',
    },
  ],
  WebRTC: [
    {
      q: 'Explain the roles of SDP Offer/Answer, ICE candidates, STUN, and TURN.',
      a: 'SDP negotiates codecs and media tracks; ICE gathers network endpoints (`host`, `srflx` via STUN) and falls back to TURN relay when symmetric NAT/firewalls block direct P2P.',
    },
    {
      q: 'How do WebRTC Mesh group calls compare to SFU architecture?',
      a: 'Mesh connects every peer directly (`N*(N-1)/2` streams — simple, no media server, best for 2-6 users). An SFU receives 1 upstream per peer and forwards selectively, scaling to larger meetings.',
    },
  ],
  SQL: [
    {
      q: 'Explain `INNER JOIN` vs `LEFT JOIN` and ACID transactions.',
      a: '`INNER JOIN` returns matching rows in both tables; `LEFT JOIN` preserves all left rows with `NULL` where right has no match. ACID ensures Atomicity, Consistency, Isolation, and Durability.',
    },
    {
      q: 'What is the N+1 query problem and how do you fix it?',
      a: 'Fetching N parent rows and running N extra queries in a loop. Fix using `JOIN`s, `WHERE id IN (...)` batching, or DataLoader caching.',
    },
  ],
  PostgreSQL: [
    {
      q: 'How does MVCC work in PostgreSQL and what do B-Tree vs GIN indexes solve?',
      a: 'MVCC keeps row versions so readers never block writers and vice versa. B-Tree indexes range/equality lookups; GIN indexes JSONB fields, arrays, and full-text search vectors.',
    },
    {
      q: 'When do you use `EXPLAIN ANALYZE` and CTEs/Window Functions?',
      a: '`EXPLAIN ANALYZE` compares estimated vs actual row counts and buffer hits; Window functions (`ROW_NUMBER()`, `RANK() OVER (...)`) compute aggregates without collapsing rows.',
    },
  ],
  Docker: [
    {
      q: 'How do multi-stage Dockerfiles shrink images and leverage layer caching?',
      a: 'Copy `package*.json` and install deps before `COPY . .` so source edits keep cached dependency layers, then copy only compiled artifacts into a slim Alpine/distroless runtime stage.',
    },
    {
      q: 'What is the difference between `CMD` and `ENTRYPOINT`?',
      a: '`ENTRYPOINT` defines the fixed executable while `CMD` supplies default arguments that can be overridden cleanly via `docker run`.',
    },
  ],
  Kubernetes: [
    {
      q: 'Explain Pod, Deployment, Service, and Liveness vs Readiness probes.',
      a: 'Deployments manage ReplicaSets for rolling updates of Pods; Services provide stable virtual DNS/load-balancing. Readiness stops traffic until ready; Liveness restarts hung containers.',
    },
    {
      q: 'How does Horizontal Pod Autoscaler (HPA) work?',
      a: 'HPA polls metrics-server CPU/memory or custom metrics and scales Deployment replica count between `minReplicas` and `maxReplicas`.',
    },
  ],
  AWS: [
    {
      q: 'How would you design a scalable web backend on AWS?',
      a: 'CloudFront + S3 for static frontend, ALB -> ECS/EKS or EC2 Auto Scaling in private subnets, RDS/MongoDB Atlas with Secrets Manager, and CloudWatch alarms.',
    },
    {
      q: 'Explain IAM Least Privilege and Security Groups vs NACLs.',
      a: 'Attach tightly scoped IAM roles (no hardcoded keys). Security Groups are stateful instance firewalls; NACLs are stateless subnet-level allow/deny rules.',
    },
  ],
  Python: [
    {
      q: 'Explain the GIL and when to use `asyncio` vs `multiprocessing`.',
      a: 'The GIL lets one thread execute Python bytecode per process; use `asyncio` for concurrent I/O and `multiprocessing` for CPU-bound parallelism.',
    },
    {
      q: 'What are generators and decorators in Python?',
      a: 'Generators (`yield`) compute items lazily with `O(1)` memory; decorators wrap functions cleanly to add auth, logging, retries, or caching.',
    },
  ],
  Java: [
    {
      q: 'How does JVM Garbage Collection (G1GC) work and why are `equals`/`hashCode` linked?',
      a: 'G1GC divides heap into regions and collects high-garbage regions first. Equal objects must return the same `hashCode` so `HashMap`/`HashSet` buckets resolve accurately.',
    },
    {
      q: 'Compare `CompletableFuture` vs `ExecutorService` for async workflows.',
      a: '`CompletableFuture` composes non-blocking pipelines (`thenApply`, `allOf`, `exceptionally`), whereas raw `ExecutorService` returns blocking `Future.get()` handles.',
    },
  ],
  'Spring Boot': [
    {
      q: 'How do Spring Boot Auto-Configuration and Dependency Injection work?',
      a: '`@SpringBootApplication` scans components and applies `@Conditional` auto-configs based on classpath beans; prefer constructor injection for immutability and unit testability.',
    },
    {
      q: 'How does `@Transactional` handle rollbacks and proxies?',
      a: 'Spring wraps beans in AOP proxies that open/commit DB transactions and roll back on unchecked `RuntimeException`s (note: self-invocation within the same class bypasses the proxy).',
    },
  ],
  Redis: [
    {
      q: 'Why is Redis fast and what caching eviction/invalidation strategies do you use?',
      a: 'In-memory key-value structures served by a single-threaded event loop eliminate lock contention. Use cache-aside with TTLs, explicit invalidation on writes, and `allkeys-lru` eviction.',
    },
    {
      q: 'How do you prevent Cache Stampede on hot keys?',
      a: 'Combine randomized TTL jitter, single-flight mutex locks, or stale-while-revalidate background refreshes.',
    },
  ],
  'REST API': [
    {
      q: 'How do idempotency, pagination, and status codes work in REST APIs?',
      a: 'Use `GET`/`PUT`/`DELETE` idempotently, `Idempotency-Key` headers for `POST` payments/retries, cursor pagination on live feeds, and accurate `201`/`400`/`401`/`403`/`409`/`429` codes.',
    },
    {
      q: 'How do you secure REST APIs against common OWASP flaws?',
      a: 'Schema validation, strict JWT expiration + short-lived refresh tokens, parameterized DB queries, CORS allowlists, and per-user/IP rate limits.',
    },
  ],
  'System Design': [
    {
      q: 'How do you design a real-time chat system like WhatsApp?',
      a: 'Gateway WebSocket servers + Presence Redis store + Message queue/DB partitioned by `chatId` + per-recipient `deliveredAt`/`seenAt` receipts + CDN for media.',
    },
    {
      q: 'How do you approach a high-traffic System Design interview step by step?',
      a: 'Clarify functional & NFR scale targets (QPS, latency), draw high-level components, model DB & APIs, analyze bottlenecks (caching, sharding, async queues), and discuss monitoring/trade-offs.',
    },
  ],
  'Machine Learning': [
    {
      q: 'Explain Overfitting vs Underfitting and Precision vs Recall.',
      a: 'High variance (overfitting) memorizes noise -> fix with regularization, dropout, or more data. Precision minimizes false positives; Recall minimizes false negatives (balance via F1 score).',
    },
    {
      q: 'How does TF-IDF + Cosine Similarity work for text matching?',
      a: 'TF-IDF weights frequent terms in a doc down-weighted across the corpus; Cosine Similarity measures the angle between normalized vectors (`[0..1]`) regardless of document length.',
    },
  ],
};

const RESUME_INTENT_RE =
  /\b(cv|resume|ats|interview|mock|prepare|preparation|tayari|taiyari|my project|my projects|my skill|my skills|my experience|self intro|tell me about yourself|introduce yourself|evaluate my answer|rate my answer|my answer|improve my|weakness|strength|hr question|job prep|shortlist)\b/i;

/** Returns true if the user's message is asking for CV analysis, resume improvement, or interview prep. */
function detectResumeIntent(prompt) {
  return RESUME_INTENT_RE.test(String(prompt || ''));
}

/** Formats the automatic MiniAI summary bubble posted right after uploading a CV. */
function formatResumeUploadSummary(resumeDoc) {
  const a = resumeDoc.analysis || {};
  const skills = a.skills || [];
  const projects = a.projects || [];
  const strengths = a.strengths || [];
  const improvements = a.improvements || [];

  const lines = [
    `**CV Attached & Analyzed:** \`${resumeDoc.fileName}\``,
    `**Detected Role Fit:** ${a.roleHint || 'Software Developer'}  |  **Experience:** ${a.experienceYears || 'Fresher'}  |  **ATS Score:** **${a.atsScore || 0}/100**\n`,
  ];

  if (skills.length > 0) {
    lines.push(`**Extracted Skills (${skills.length}):** ${skills.slice(0, 18).join(', ')}`);
  } else {
    lines.push('**Extracted Skills:** No standard tech keywords matched automatically — ask me anything about your target role!');
  }

  if (projects.length > 0) {
    lines.push('\n**Key Projects / Highlights Detected:**');
    for (const p of projects.slice(0, 3)) {
      lines.push(`- ${p}`);
    }
  }

  if (strengths.length > 0) {
    lines.push('\n**CV Strengths:**');
    for (const s of strengths) lines.push(`- ${s}`);
  }

  if (improvements.length > 0) {
    lines.push('\n**Top ATS Improvements:**');
    for (const imp of improvements.slice(0, 3)) lines.push(`- ${imp}`);
  }

  lines.push(
    '\n**Ab mujhse yeh pooch sakte ho:**\n' +
      '- `"Prepare interview questions from my CV"`\n' +
      '- `"Project deep-dive questions"`\n' +
      '- `"Start mock interview"` ya `"Tell me about yourself script from my CV"`\n' +
      '- `"Improve my CV & ATS score"`'
  );

  return lines.join('\n');
}

/** Builds tailored ATS / Resume Improvement feedback grounded in the parsed CV. */
function buildAtsImprovementReply(resumeDoc) {
  const a = resumeDoc.analysis || {};
  const skills = a.skills || [];
  const topStack = skills.slice(0, 4).join(', ') || 'your core tech stack';
  const lines = [
    `**CV Review & ATS Optimization — \`${resumeDoc.fileName}\`**`,
    `Current **ATS Score:** **${a.atsScore || 0}/100** (${a.roleHint}, ${a.experienceYears})\n`,
  ];

  if ((a.strengths || []).length > 0) {
    lines.push('**What is working well:**');
    for (const s of a.strengths) lines.push(`- ${s}`);
  }

  if ((a.improvements || []).length > 0) {
    lines.push('\n**Priority Fixes to Boost Shortlisting:**');
    for (const imp of a.improvements) lines.push(`- ${imp}`);
  }

  lines.push(
    '\n**Bullet-Point Rewrite Formula (`Action Verb + Tech Stack + Measurable Impact`):**',
    `- *Weak:* Worked on backend APIs and frontend pages using ${topStack}.`,
    `- *Strong:* Engineered scalable modules with **${topStack}**, cutting API latency by **35%** and improving test reliability across **10k+ requests/day**.`,
    '\n*Tip: Har project ke niche **Tech Stack** aur **1 metric** (latency, users, load time, or test coverage) zaroor likho.*'
  );

  return { reply: lines.join('\n'), engine: 'cv-prep', intent: 'cv_ats_review', confidence: 1 };
}

/** Builds Project Deep-Dive interview questions referencing the user's detected project lines. */
function buildProjectDeepDiveReply(resumeDoc) {
  const a = resumeDoc.analysis || {};
  const projects = a.projects || [];
  const skills = a.skills || [];
  const stackLabel = skills.slice(0, 5).join(', ') || 'your tech stack';

  const lines = [`**Project Deep-Dive Interview Prep (${a.roleHint})**\n`];

  if (projects.length > 0) {
    lines.push('**Detected from your CV:**');
    for (const p of projects.slice(0, 3)) lines.push(`- ${p}`);
  } else {
    lines.push(`**Target Stack Focus:** ${stackLabel}`);
  }

  lines.push(
    '\n**Explain Your Project Using the 4-Step STAR + Architecture Flow (2 mins max):**',
    `1. **Problem & Scale:** Who used it and what bottleneck did it solve?`,
    `2. **Architecture & Stack:** Why did you choose **${stackLabel}** over alternatives?`,
    `3. **Hardest Bug / Trade-off:** Describe 1 tricky race condition, slow query, or state bug and how you fixed it.`,
    `4. **Impact Metrics:** Latency improvement, bundle reduction, uptime, or user throughput.`,
    '\n**5 Tough Cross-Questions Interviewers Will Ask on Your CV Projects:**',
    `1. *Data Flow:* Walk me through a request end-to-end from UI click -> API -> DB -> real-time update.`,
    `2. *Scaling:* If traffic grows **10x** tomorrow, which component breaks first and how do you scale it?`,
    `3. *Security:* How did you handle auth validation, rate limiting, and injection/XSS protection?`,
    `4. *Failure Handling:* What happens if the database or third-party service times out mid-request?`,
    `5. *Testing & Trade-offs:* What would you refactor if you rebuilt this project today?`,
    '\n*Practice tip: Apna short project explanation yahan type karo with `"my answer: ..."` — main feedback dunga!*'
  );

  return { reply: lines.join('\n'), engine: 'cv-prep', intent: 'cv_project_prep', confidence: 1 };
}

/** Builds a personalized "Tell me about yourself" script, Mock Interview plan, or evaluates an answer. */
function buildMockInterviewReply(prompt, resumeDoc) {
  const a = resumeDoc.analysis || {};
  const skills = a.skills || [];
  const projects = a.projects || [];
  const lower = String(prompt || '').toLowerCase();

  // Handle user submitting a practice answer for review
  if (/\b(my answer|evaluate|rate my answer|feedback on)\b/i.test(lower) && prompt.length > 55) {
    const hasMetrics = /\d+\s*(%|x|ms|s|users|req|gb|mb)/i.test(prompt);
    const hasTech = skills.some((s) => lower.includes(s.toLowerCase()));
    const wordCount = prompt.trim().split(/\s+/).length;

    const lines = [
      '**Mock Answer Evaluation (Based on Your CV)**\n',
      `- **Clarity & Length:** ${wordCount} words ${wordCount < 25 ? '(too brief — add an example from your CV)' : wordCount > 180 ? '(a bit long — tighten to 60–90 seconds)' : '(well-paced!)'}`,
      `- **CV Tech Alignment:** ${hasTech ? 'Good — you connected your answer to skills on your CV.' : `Try explicitly mentioning your CV skills (**${skills.slice(0, 4).join(', ') || 'core stack'}**) so the interviewer verifies real hands-on depth.`}`,
      `- **Quantifiable Proof:** ${hasMetrics ? 'Strong — including numbers/metrics boosts credibility!' : 'Add 1 concrete number or outcome (e.g., latency %, users handled, or error reduction).'}`,
      '\n**Next Step:** Ask `"Project deep-dive questions"` or paste your next answer with `"my answer: ..."`.',
    ];
    return { reply: lines.join('\n'), engine: 'cv-prep', intent: 'cv_answer_feedback', confidence: 1 };
  }

  const topSkills = skills.slice(0, 5).join(', ') || 'modern web & backend technologies';
  const leadProject = projects[0] ? projects[0].slice(0, 110) : `production ${a.roleHint} applications`;

  const lines = [
    `**Personalized Mock Interview & Intro Script (${a.roleHint})**\n`,
    '**1. Ready-to-Use 60-Second "Tell Me About Yourself" Script:**',
    `> "Hi, I'm a **${a.roleHint}** (${a.experienceYears}) specializing in **${topSkills}**. Recently I worked on **${leadProject}**, where I focused on clean layered architecture, reliability, and performance. Now I'm looking for a role where I can ship high-impact features, own end-to-end systems, and grow with a strong engineering team."\n`,
    '**2. Mock Interview Round 1 (Answer these 4 questions right here with `"my answer: ..."`):**',
    `1. **Opening:** Walk me through your strongest project (**${leadProject}**) and your exact ownership.`,
    `2. **Core Tech:** What production challenges have you faced using **${skills[0] || 'React'}** & **${skills[1] || 'Node.js'}**?`,
    `3. **Debugging Scenario:** An endpoint suddenly starts returning intermittent ` + '`502`/`500`' + ` errors under load — how do you root-cause it step by step?`,
    `4. **HR / Behavioral:** Tell me about a tight deadline or disagreement with a teammate and how you resolved it cleanly.`,
  ];

  return { reply: lines.join('\n'), engine: 'cv-prep', intent: 'cv_mock_interview', confidence: 1 };
}

/** Generates technical Q&A cards specifically matching the skills extracted from the user's CV in Topic-Wise Q->A format. */
function buildSkillQaReply(resumeDoc) {
  const a = resumeDoc.analysis || {};
  const skills = a.skills || [];

  if (skills.length === 0) {
    return buildMockInterviewReply('', resumeDoc);
  }

  const lines = [
    `## Personalized Interview Q&A From Your CV (\`${resumeDoc.fileName}\`)`,
    `Role Focus: **${a.roleHint}**  |  Topics Covered: **${skills.slice(0, 5).join(', ')}**\n`,
  ];

  // Prioritize skills that have deep curated questions in SKILL_INTERVIEW_BANK
  const matched = [];
  const unmatched = [];
  for (const skill of skills) {
    if (SKILL_INTERVIEW_BANK[skill]) matched.push(skill);
    else unmatched.push(skill);
  }

  const selected = [...matched, ...unmatched].slice(0, 5);
  let qNum = 1;
  selected.forEach((skill, idx) => {
    const bank = SKILL_INTERVIEW_BANK[skill];
    lines.push(`### ${idx + 1}. ${skill}`);
    if (bank) {
      bank.forEach((item) => {
        lines.push(`**Q${qNum}. ${item.q}**`);
        lines.push(`**Answer:** ${item.a}`);
        lines.push('');
        qNum += 1;
      });
    } else {
      lines.push(
        `**Q${qNum}. Where did you use ${skill} in your projects, and what trade-off or bottleneck did you solve?**`
      );
      lines.push(
        `**Answer:** Explain the problem context, why **${skill}** fit best, how you tested/secured it, and the measurable result.`
      );
      lines.push('');
      qNum += 1;
    }
  });

  lines.push(
    '*Tip: Kisi ek technology par deep list chahiye to `"React interview questions"` ya `"Node.js interview questions"` likho, ya `"Start mock interview"` try karo.*'
  );

  return { reply: lines.join('\n').trim(), engine: 'cv-prep', intent: 'cv_skill_qa', confidence: 1 };
}

/**
 * Generates a tailored, structured preparation answer from the user's persisted CV document.
 */
function generateResumeResponse(prompt, resumeDoc) {
  const text = String(prompt || '').toLowerCase();

  if (/\b(ats|improve|score|weak|fix|missing|rewrite|shortlist|review my cv|analyze my cv)\b/i.test(text)) {
    return buildAtsImprovementReply(resumeDoc);
  }

  if (/\b(project|projects|architecture|deep[- ]?dive|system)\b/i.test(text)) {
    return buildProjectDeepDiveReply(resumeDoc);
  }

  if (
    /\b(mock|self intro|introduce|tell me about yourself|hr question|behavioral|my answer|evaluate|rate my)\b/i.test(
      text
    )
  ) {
    return buildMockInterviewReply(prompt, resumeDoc);
  }

  return buildSkillQaReply(resumeDoc);
}

module.exports = {
  detectResumeIntent,
  formatResumeUploadSummary,
  generateResumeResponse,
};
