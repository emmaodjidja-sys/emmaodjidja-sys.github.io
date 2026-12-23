// The one home for the copy rules. The validator, the unit tests and the browser tests all import from here.
export const BANNED = [/\bsits?\b/i, /\brather than\b/i, /\bcarr(y|ies|ied|ying)\b/i, /stretched thin/i, /clearest/i,
  /[\u2013\u2014]/, /[\u2190-\u21ff\u27f5-\u27ff]/, /\bgenuinely\b/i, /\bhonestly\b/i, /straightforward/i, /, not \w/i];

// Returns one line per violation found in the text; an empty list means the text is clean.
export const hits = text => BANNED.map(re => { const m = text.match(re); return m ? `${re} near "${text.slice(Math.max(0, m.index - 40), m.index + 40)}"` : null; }).filter(Boolean);

// The text without its web addresses: an address is quoted as its publisher wrote it, and its words are not ours.
export const withoutAddresses = text => text.replace(/https?:\/\/[^\s"'<>)]+/g, '');

// String and template literal chunks of a JS source, without comments.
export function literals(src) {
  const out = []; let i = 0; const n = src.length;
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { i = src.indexOf('\n', i); if (i < 0) break; continue; }
    if (c === '/' && d === '*') { i = src.indexOf('*/', i) + 2; if (i < 2) break; continue; }
    if (c === '"' || c === "'" || c === '`') {
      let j = i + 1, s = '';
      while (j < n && src[j] !== c) { if (src[j] === '\\') { s += src[j + 1]; j += 2; } else { s += src[j++]; } }
      out.push(s); i = j + 1; continue;
    }
    i++;
  }
  return out;
}

// The comments of a JS source, line and block, with string and template literals passed over.
export function comments(src) {
  const out = []; let i = 0; const n = src.length;
  while (i < n) {
    const c = src[i], d = src[i + 1];
    if (c === '/' && d === '/') { let j = src.indexOf('\n', i); if (j < 0) j = n; out.push(src.slice(i + 2, j)); i = j; continue; }
    if (c === '/' && d === '*') { let j = src.indexOf('*/', i + 2); if (j < 0) j = n; out.push(src.slice(i + 2, j)); i = j + 2; continue; }
    if (c === '"' || c === "'" || c === '`') { let j = i + 1; while (j < n && src[j] !== c) j += src[j] === '\\' ? 2 : 1; i = j + 1; continue; }
    i++;
  }
  return out;
}
