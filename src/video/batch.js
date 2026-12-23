export function at(rows, time) {
  let lo = 0,
    hi = rows.length;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (rows[m].at <= time) lo = m + 1;
    else hi = m;
  }
  return lo - 1;
}

export const language = (s) =>
  /[\u3040-\u30ff]/.test(s) ? 'ja' : /[a-z]{2}/i.test(s) && !/\p{Script=Han}/u.test(s) ? 'en' : '';

// Limit the payload independently of how a site exposes caption tracks.
export function selectCues(s, cloud, time) {
  const texts = new Set();
  const limit = cloud ? 24 : 1;
  let remaining = 6100;
  function add(text) {
    if (
      !text ||
      texts.has(text) ||
      s.refined.has(text) ||
      s.rejected?.has(text) ||
      text.length > 600 ||
      text.length > remaining ||
      texts.size >= limit ||
      !language(text)
    )
      return;
    texts.add(text);
    remaining -= text.length;
  }
  if (cloud && !s.rows.length) for (const text of s.recent.slice(-12)) add(text);
  add(s.current);
  if (s.found) {
    const until = time + (cloud ? 65 : 9);
    for (let i = Math.max(0, at(s.rows, time)); i < s.rows.length && texts.size < limit; i++) {
      const row = s.rows[i];
      if (row.at >= until) break;
      if (row.at >= time) add(row.text);
    }
  }
  return [...texts];
}
