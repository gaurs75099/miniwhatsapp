/**
 * @file Live Web Knowledge Search service querying public, zero-CAPTCHA JSON APIs
 * (DuckDuckGo Instant Answer, Wikipedia Search + Summary, and StackOverflow Search)
 * so MiniAI can answer open-ended general knowledge, tech, and coding questions without a Cloud LLM key.
 */

const USER_AGENT = 'MiniWhatsApp-MiniAI/1.0 (https://localhost)';

const CODING_SIGNAL_RE =
  /\b(error|bug|exception|stacktrace|syntax|code|how to|fix|js|javascript|typescript|react|node|nodejs|python|java|sql|mysql|postgres|postgresql|mongodb|docker|kubernetes|k8s|api|rest|graphql|css|html|git|npm|express|next|redux|tailwind|aws|linux|regex|async|promise|cors|jwt|oauth|webrtc|socket)\b/i;

/**
 * Strips English and Hinglish conversational filler words so search APIs receive
 * focused keywords rather than greetings or question wrappers.
 */
function normalizeSearchQuery(prompt) {
  let cleaned = String(prompt || '').trim();
  // Remove leading greetings or Hinglish question starters
  cleaned = cleaned
    .replace(
      /^(please|pls|hey|hi|hello|bhai|bro|sir|can you|could you|tell me|explain|define|search|google|find|kya aap|mujhe|batao|bata do|batana|samjhao)\b[\s,:-]*/gi,
      ''
    )
    .replace(
      /^(what is|what are|who is|who was|where is|when was|how does|how do|how to|why is|meaning of|full form of)\b[\s,:-]*/i,
      ''
    )
    .replace(/\b(kya hai|kya hota hai|kya hoti hai|kaun hai|kaise kaam karta hai|batao|bata do|in hindi|in hinglish)\b/gi, '')
    .replace(/[?!.]+$/g, '')
    .replace(/\s+/g, ' ')
    .trim();

  return cleaned || String(prompt || '').trim();
}

/** Detects whether a user query is programming/engineering related. */
function isProgrammingQuery(prompt) {
  return CODING_SIGNAL_RE.test(String(prompt || ''));
}

/** Combines an optional caller AbortSignal with a hard timeout signal. */
function buildTimeoutSignal(parentSignal, ms) {
  const timeoutSig = AbortSignal.timeout(ms);
  return parentSignal ? AbortSignal.any([parentSignal, timeoutSig]) : timeoutSig;
}

/** Queries DuckDuckGo's free Instant Answer JSON endpoint. */
async function fetchDuckDuckGo(query, signal) {
  const url = `https://api.duckduckgo.com/?q=${encodeURIComponent(query)}&format=json&no_html=1&skip_disambig=1`;
  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: buildTimeoutSignal(signal, 5000),
  });
  if (!res.ok) return null;

  const data = await res.json();
  const heading = (data.Heading || '').trim();
  const abstract = (data.AbstractText || '').trim();
  const abstractUrl = (data.AbstractURL || '').trim();

  // Extract concise text snippets from flat or one-level-nested RelatedTopics
  const related = [];
  if (Array.isArray(data.RelatedTopics)) {
    for (const item of data.RelatedTopics) {
      if (item && item.Text) {
        related.push(item.Text.trim());
      } else if (item && Array.isArray(item.Topics)) {
        for (const sub of item.Topics) {
          if (sub && sub.Text) related.push(sub.Text.trim());
        }
      }
      if (related.length >= 3) break;
    }
  }

  if (!abstract && related.length === 0) return null;
  return { heading, abstract, url: abstractUrl, related: related.slice(0, 3) };
}

/** Queries Wikipedia's search API for the top title, then fetches its clean REST summary. */
async function fetchWikipedia(query, signal) {
  const searchUrl = `https://en.wikipedia.org/w/api.php?action=query&list=search&srsearch=${encodeURIComponent(
    query
  )}&format=json&srlimit=3`;

  const searchRes = await fetch(searchUrl, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: buildTimeoutSignal(signal, 5000),
  });
  if (!searchRes.ok) return null;

  const searchData = await searchRes.json();
  const hits = searchData?.query?.search;
  if (!Array.isArray(hits) || hits.length === 0) return null;

  const topTitle = hits[0].title;
  const summaryUrl = `https://en.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(topTitle)}`;
  const summaryRes = await fetch(summaryUrl, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: buildTimeoutSignal(signal, 5000),
  });
  if (!summaryRes.ok) return null;

  const summary = await summaryRes.json();
  const extract = (summary.extract || '').trim();
  if (!extract) return null;

  return {
    title: summary.title || topTitle,
    description: (summary.description || '').trim(),
    extract,
    url: summary.content_urls?.desktop?.page || `https://en.wikipedia.org/wiki/${encodeURIComponent(topTitle)}`,
  };
}

/** Queries StackOverflow's public StackExchange API for accepted answers on coding doubts. */
async function fetchStackOverflow(query, signal) {
  const url = `https://api.stackexchange.com/2.3/search/advanced?order=desc&sort=relevance&site=stackoverflow&accepted=True&pagesize=3&q=${encodeURIComponent(
    query
  )}`;

  const res = await fetch(url, {
    headers: { 'User-Agent': USER_AGENT, Accept: 'application/json' },
    signal: buildTimeoutSignal(signal, 5000),
  });
  if (!res.ok) return null;

  const data = await res.json();
  const items = Array.isArray(data?.items) ? data.items : [];
  if (items.length === 0) return null;

  return items.slice(0, 3).map((item) => ({
    title: String(item.title || '')
      .replace(/&quot;/g, '"')
      .replace(/&#39;/g, "'")
      .replace(/&amp;/g, '&')
      .replace(/&lt;/g, '<')
      .replace(/&gt;/g, '>'),
    link: item.link,
    score: item.score,
  }));
}

/**
 * Searches live public knowledge APIs in parallel and synthesizes a clear, source-cited
 * markdown answer for MiniAI. Returns `null` if offline or no usable matches were found.
 */
async function searchWebKnowledge(prompt, signal) {
  const query = normalizeSearchQuery(prompt);
  if (!query || query.length < 2) return null;

  const isCode = isProgrammingQuery(prompt);
  const combinedSignal = buildTimeoutSignal(signal, 6500);

  const tasks = [
    fetchWikipedia(query, combinedSignal),
    fetchDuckDuckGo(query, combinedSignal),
    isCode ? fetchStackOverflow(query, combinedSignal) : Promise.resolve(null),
  ];

  const [wikiSettled, ddgSettled, soSettled] = await Promise.allSettled(tasks);
  const wiki = wikiSettled.status === 'fulfilled' ? wikiSettled.value : null;
  const ddg = ddgSettled.status === 'fulfilled' ? ddgSettled.value : null;
  const stackOverflow = soSettled.status === 'fulfilled' ? soSettled.value : null;

  if (!wiki && !ddg && (!stackOverflow || stackOverflow.length === 0)) {
    return null;
  }

  const lines = [];
  const topicTitle = (wiki && wiki.title) || (ddg && ddg.heading) || query;
  const subtitle = wiki && wiki.description ? ` — *${wiki.description}*` : '';
  lines.push(`**${topicTitle}**${subtitle}\n`);

  // Choose the richer primary explanation and include the second source if it adds distinct context
  const wikiExtract = wiki ? wiki.extract : '';
  const ddgAbstract = ddg ? ddg.abstract : '';

  if (wikiExtract && ddgAbstract) {
    const primary = wikiExtract.length >= ddgAbstract.length ? wikiExtract : ddgAbstract;
    const secondary = primary === wikiExtract ? ddgAbstract : wikiExtract;
    lines.push(primary);
    const primaryPrefix = primary.slice(0, 60).toLowerCase();
    if (!secondary.toLowerCase().startsWith(primaryPrefix) && secondary.length > 40) {
      lines.push(`\n**Quick Overview:** ${secondary}`);
    }
  } else if (wikiExtract) {
    lines.push(wikiExtract);
  } else if (ddgAbstract) {
    lines.push(ddgAbstract);
  }

  if (ddg && ddg.related && ddg.related.length > 0) {
    lines.push('\n**Key Highlights / Related Topics:**');
    for (const item of ddg.related) {
      lines.push(`- ${item}`);
    }
  }

  if (stackOverflow && stackOverflow.length > 0) {
    lines.push('\n**Relevant StackOverflow Discussions (Accepted Answers):**');
    for (const q of stackOverflow) {
      lines.push(`- ${q.title} (${q.link})`);
    }
  }

  // Cite direct verified source URLs so user can read deeper if desired
  const sources = [];
  if (wiki && wiki.url) sources.push(`Wikipedia: ${wiki.url}`);
  if (ddg && ddg.url && (!wiki || ddg.url !== wiki.url)) sources.push(`DuckDuckGo Reference: ${ddg.url}`);

  if (sources.length > 0) {
    lines.push('\n**Sources:**');
    for (const src of sources) {
      lines.push(`- ${src}`);
    }
  }

  return {
    reply: lines.join('\n').trim(),
    engine: 'web-search',
    intent: 'web_search',
    confidence: null,
  };
}

module.exports = {
  normalizeSearchQuery,
  isProgrammingQuery,
  searchWebKnowledge,
};
