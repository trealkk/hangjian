// Recover UTF-8 read as Latin-1 or Windows-1252, but only for complete byte
// sequences. Do not reinterpret ordinary accents or replace missing bytes.
const cp1252 = '€\u0081‚ƒ„…†‡ˆ‰Š‹Œ\u008dŽ\u008f\u0090‘’“”•–—˜™š›œ\u009džŸ';
const sequence = /[\u00c2-\u00f4][\u0080-\u00bf€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ]{1,3}/gu;
let decoder;
function repair(s) {
  if (!/[\u00c2-\u00f4]/u.test(s) || typeof TextDecoder === 'undefined') return s;
  return s.replace(sequence, (run) => {
    const bytes = Uint8Array.from(run, (c) =>
      c.charCodeAt(0) <= 255 ? c.charCodeAt(0) : cp1252.indexOf(c) + 128,
    );
    try {
      decoder ??= new TextDecoder('utf-8', { fatal: true });
      return decoder.decode(bytes);
    } catch {
      return run;
    }
  });
}

const entities = { amp: '&', lt: '<', gt: '>', nbsp: ' ', quot: '"', apos: "'", lrm: '', rlm: '' };
function decode(s) {
  return s.replace(/&(amp|lt|gt|nbsp|quot|apos|lrm|rlm|#(?:x[\da-f]{1,6}|\d{1,7}));/gi, (_, name) => {
    if (name[0] !== '#') return entities[name.toLowerCase()];
    const code = name[1].toLowerCase() === 'x' ? parseInt(name.slice(2), 16) : Number(name.slice(1));
    return code > 0 && code <= 0x10ffff && !(code >= 0xd800 && code <= 0xdfff)
      ? String.fromCodePoint(code)
      : '';
  });
}

export function clean(value) {
  if (typeof value !== 'string' || value.length > 65536) return '';
  // X's per-word timing attributes routinely exceed the length of the dialogue.
  // Strip them before applying any display/translation limit. Never parse as HTML.
  const text = decode(decode(value))
    .replace(/(?:<|＜|\[|【)\s*\/?\s*x-word-ms\b[^<>＞\]】]*(?:>|＞|\]|】)/gi, '')
    .replace(/<\/?(?:[a-z][\w.:-]*|(?:\d{2}:)?\d{2}:\d{2}[.,]\d{3})(?:\s[^<>]*)?>/gi, '')
    .replace(/^\s*(?:\d+\s+)?(?:\d+:)?\d\d:\d\d[.,]\d{3}\s*-->\s*(?:\d+:)?\d\d:\d\d[.,]\d{3}[^\n]*\n/, '')
    .replace(/[\u200b\u200e\u200f\u202a-\u202e\u2066-\u2069\ufeff]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (/x-word-ms\b|character_ranges\s*=|\bms\s*=\s*\d+(?:,\d+){2,}/i.test(text)) return '';
  const repaired = repair(text);
  if (/[\p{Cc}\ufffd]/u.test(repaired)) return '';
  return repaired.slice(0, 600);
}

export function cueText(track) {
  return [...new Set(Array.from(track?.activeCues || [], (c) => clean(c.text)).filter(Boolean))]
    .join(' ')
    .slice(0, 600);
}
