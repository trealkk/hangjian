const sentences = new Intl.Segmenter('en', { granularity: 'sentence' });
export function localSegments(text, literals) {
  // Keep code and math intact. Reuse unchanged sentences during live edits.
  if (literals.length || /[\x60$]|\\[([]/.test(text)) return [text];
  return Array.from(sentences.segment(text), (x) => x.segment.trim())
    .filter(Boolean)
    .flatMap(splitText);
}
export function splitText(text) {
  const out = [];
  while (text.length > 3200) {
    const k = Math.max(text.lastIndexOf('. ', 3100), text.lastIndexOf(' ', 3100));
    const n = k > 1400 ? k + 1 : 3100;
    out.push(text.slice(0, n));
    text = text.slice(n);
  }
  out.push(text);
  return out;
}
