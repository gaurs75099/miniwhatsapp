/**
 * @file Safe arithmetic and percentage query solver (uses a recursive-descent parser, never eval()).
 */

/** Tokenizes numeric literals, operators (`+ - * / ^ %`), and parentheses. */
function tokenizeExpression(expr) {
  const tokens = [];
  let i = 0;
  while (i < expr.length) {
    const ch = expr[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }
    if (/[0-9.]/.test(ch)) {
      let numStr = '';
      while (i < expr.length && /[0-9.]/.test(expr[i])) {
        numStr += expr[i];
        i += 1;
      }
      const val = Number(numStr);
      if (!Number.isFinite(val)) return null;
      tokens.push({ type: 'num', value: val });
      continue;
    }
    if ('+-*/^()'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }
    return null;
  }
  return tokens;
}

/** Evaluates a tokenized arithmetic expression respecting operator precedence and parentheses. */
function evaluateTokens(tokens) {
  let pos = 0;
  const peek = () => tokens[pos];
  const consume = () => tokens[pos++];

  function parsePrimary() {
    const tok = peek();
    if (!tok) throw new Error('Unexpected end');
    if (tok.type === 'op' && tok.value === '-') {
      consume();
      return -parsePrimary();
    }
    if (tok.type === 'op' && tok.value === '+') {
      consume();
      return parsePrimary();
    }
    if (tok.type === 'op' && tok.value === '(') {
      consume();
      const val = parseAddSub();
      if (!peek() || peek().value !== ')') throw new Error('Missing closing parenthesis');
      consume();
      return val;
    }
    if (tok.type === 'num') {
      consume();
      return tok.value;
    }
    throw new Error('Unexpected token');
  }

  function parsePower() {
    let left = parsePrimary();
    while (peek() && peek().type === 'op' && peek().value === '^') {
      consume();
      left = Math.pow(left, parsePower());
    }
    return left;
  }

  function parseMulDiv() {
    let left = parsePower();
    while (peek() && peek().type === 'op' && (peek().value === '*' || peek().value === '/')) {
      const op = consume().value;
      const right = parsePower();
      if (op === '/' && right === 0) throw new Error('Division by zero');
      left = op === '*' ? left * right : left / right;
    }
    return left;
  }

  function parseAddSub() {
    let left = parseMulDiv();
    while (peek() && peek().type === 'op' && (peek().value === '+' || peek().value === '-')) {
      const op = consume().value;
      const right = parseMulDiv();
      left = op === '+' ? left + right : left - right;
    }
    return left;
  }

  const result = parseAddSub();
  if (pos !== tokens.length) throw new Error('Trailing tokens');
  return result;
}

/**
 * Attempts to solve arithmetic or percentage doubts like `"18% of 2500"` or `"calculate (12 + 8) * 5"`.
 * @returns {string | null}
 */
function trySolveMath(prompt) {
  const text = String(prompt || '').trim();
  if (!text) return null;

  // Percentage query: "18% of 2500" or "what is 15 percent of 800?"
  const pctMatch = text.match(/(\d+(?:\.\d+)?)\s*(?:%|percent)\s+of\s+(\d+(?:\.\d+)?)/i);
  if (pctMatch) {
    const pct = Number(pctMatch[1]);
    const base = Number(pctMatch[2]);
    const ans = Number(((pct / 100) * base).toFixed(6));
    return `**Calculation Result:**\n\`${pct}% of ${base}\` = **${ans}**`;
  }

  // Strip common natural-language prefixes around a pure arithmetic expression
  const cleaned = text
    .replace(/^(what\s+is|calculate|solve|eval|compute|find)\s+/i, '')
    .replace(/[?=\s]+$/g, '')
    .replace(/x/gi, '*')
    .trim();

  if (!/\d/.test(cleaned) || !/[+\-*/^]/.test(cleaned)) return null;

  const tokens = tokenizeExpression(cleaned);
  if (!tokens || tokens.length < 3) return null;

  try {
    const raw = evaluateTokens(tokens);
    if (!Number.isFinite(raw)) return null;
    const formatted = Number.isInteger(raw) ? raw : Number(raw.toFixed(6));
    return `**Calculation Result:**\n\`${cleaned}\` = **${formatted}**`;
  } catch (err) {
    if (err.message === 'Division by zero') {
      return 'Division by zero is undefined (`÷ 0`).';
    }
    return null;
  }
}

module.exports = { trySolveMath };
