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
