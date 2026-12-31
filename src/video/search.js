// Index repeated lines once per query. As captions arrive, recheck only the
// changed text and any evicted translation. Keep the same result object while
// the visible matches are unchanged so the panel can preserve keyboard focus.
export function transcriptSearch(translation) {
  let positions, matches, query, indices;
  const includes = (text) => (text + ' ' + translation(text)).toLowerCase().includes(query);
  function reset(items, term) {
    positions = new Map();
    matches = new Set();
    indices = [];
    query = term;
    if (!term) return indices;
    items.forEach(({ text }, i) => {
      if (!positions.has(text)) {
        positions.set(text, []);
        if (includes(text)) matches.add(text);
      }
      positions.get(text).push(i);
      if (matches.has(text)) indices.push(i);
    });
    return indices;
  }
  function change(text) {
    if (!positions?.has(text)) return;
    const yes = includes(text);
    if (yes === matches.has(text)) return;
    if (yes) matches.add(text);
    else matches.delete(text);
    indices = null;
  }
  function results() {
    if (!indices) {
      indices = [];
      for (const text of matches) for (const i of positions.get(text)) indices.push(i);
      indices.sort((a, b) => a - b);
    }
    return indices;
  }
  return { reset, change, results };
}
