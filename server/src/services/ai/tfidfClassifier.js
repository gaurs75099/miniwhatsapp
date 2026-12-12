/**
 * @file Pure-JS TF-IDF + Cosine Similarity ML text classifier for local NLP doubt resolution.
 */
const { KNOWLEDGE_BASE } = require('./knowledgeBase');

const STOPWORDS = new Set([
  'a', 'an', 'the', 'is', 'am', 'are', 'was', 'were', 'be', 'been', 'to', 'of', 'in',
  'on', 'at', 'for', 'with', 'by', 'from', 'as', 'and', 'or', 'but', 'if', 'it', 'this',
  'that', 'my', 'your', 'me', 'you', 'we', 'i', 'do', 'does', 'did', 'can', 'could',
  'would', 'should', 'please', 'tell', 'about', 'what', 'who', 'where', 'when', 'why',
  'which', 'how', 'ka', 'ki', 'ke', 'ko', 'hai', 'hain', 'ho', 'mein', 'me', 'se', 'par',
  'kya', 'kaise', 'bhai', 'kr', 'kar', 'karo', 'karen',
]);

/** Tokenizes text into normalized lowercase keywords, removing punctuation and common stopwords. */
function tokenize(text) {
  const raw = String(text || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const filtered = raw.filter((t) => !STOPWORDS.has(t) && t.length > 1);
  return filtered.length > 0 ? filtered : raw;
}

/** Computes Term Frequency map for a list of tokens. */
function computeTf(tokens) {
  const counts = new Map();
  for (const t of tokens) {
    counts.set(t, (counts.get(t) || 0) + 1);
  }
  const len = Math.max(tokens.length, 1);
  const tf = new Map();
  for (const [term, cnt] of counts.entries()) {
    tf.set(term, cnt / len);
  }
  return tf;
}

/** Builds the precomputed TF-IDF vector index once at module load. */
function buildModel(corpus) {
  const docs = [];
  const docFreq = new Map();

  for (const entry of corpus) {
    for (const sample of entry.samples) {
      const tokens = tokenize(sample);
      const unique = new Set(tokens);
      for (const term of unique) {
        docFreq.set(term, (docFreq.get(term) || 0) + 1);
      }
      docs.push({
        intent: entry.intent,
        reply: entry.reply,
        tokens,
      });
    }
  }

  const totalDocs = docs.length;
  const idf = new Map();
  for (const [term, df] of docFreq.entries()) {
    idf.set(term, Math.log((totalDocs + 1) / (df + 1)) + 1);
  }

  const vectors = docs.map((doc) => {
    const tf = computeTf(doc.tokens);
    const vec = new Map();
    let normSq = 0;
    for (const [term, tfVal] of tf.entries()) {
      const weight = tfVal * (idf.get(term) || 1);
      vec.set(term, weight);
      normSq += weight * weight;
    }
    return {
      intent: doc.intent,
      reply: doc.reply,
      vec,
      norm: Math.sqrt(normSq) || 1,
    };
  });

  const defaultOdfIdf = Math.log(totalDocs + 1) + 1;
  return { idf, vectors, defaultOdfIdf };
}

const MODEL = buildModel(KNOWLEDGE_BASE);

/**
 * Classifies a user prompt against the trained TF-IDF model using Cosine Similarity.
 * @returns {{ intent: string, reply: string, confidence: number } | null}
 */
function classifyDoubt(prompt) {
  const tokens = tokenize(prompt);
  if (tokens.length === 0) return null;

  const tf = computeTf(tokens);
  const queryVec = new Map();
  let queryNormSq = 0;
  for (const [term, tfVal] of tf.entries()) {
    const weight = tfVal * (MODEL.idf.get(term) || MODEL.defaultOdfIdf);
    queryVec.set(term, weight);
    queryNormSq += weight * weight;
  }
  const queryNorm = Math.sqrt(queryNormSq);
  if (queryNorm === 0) return null;

  let best = null;
  for (const doc of MODEL.vectors) {
    let dot = 0;
    for (const [term, qWeight] of queryVec.entries()) {
      const dWeight = doc.vec.get(term);
      if (dWeight) dot += qWeight * dWeight;
    }
    const similarity = dot / (queryNorm * doc.norm);
    if (!best || similarity > best.confidence) {
      best = {
        intent: doc.intent,
        reply: doc.reply,
        confidence: Number(similarity.toFixed(3)),
      };
    }
  }

  // Require >= 0.22 cosine confidence so general web questions route cleanly to live Web Search
  if (!best || best.confidence < 0.22) return null;
  return best;
}

module.exports = { classifyDoubt };
