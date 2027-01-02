// The only target language is Simplified Chinese. Notes never enter a translation request.
const limit = 300;
export function parseTerms(text) {
  const terms = new Map();
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    if (!line.trim()) continue;
    const [src, zh, note = '', ...extra] = line.split(/\t+|\s*=>\s*/).map((x) => x.trim());
    if (!src || !zh || src.length > 80 || zh.length > 120 || note.length > 160 || extra.length)
      throw Error('第 ' + (i + 1) + ' 行需要原词、译名和可选备注，用 Tab 或 => 分隔');
    const sensitive = src.startsWith('!');
    const term = sensitive ? src.slice(1).trim() : src;
    if (!term) throw Error('第 ' + (i + 1) + ' 行缺少原词');
    const key = sensitive ? '!' + term : term.toLowerCase();
    if (terms.has(key)) throw Error('第 ' + (i + 1) + ' 行与前面的原词重复');
    terms.set(key, { term, zh, note, sensitive });
    if (terms.size > limit) throw Error('最多可以保存 300 条术语');
  }
  return [...terms.values()];
}
const escape = (s) => s.replace(/[.*+?^$()|[\]\\]/g, '\\$&');
const word = (c) => /[a-zA-Z0-9_]/.test(c);
function pattern(t) {
  return (word(t[0]) ? '(?<![a-zA-Z0-9_])' : '') + escape(t) + (word(t.at(-1)) ? '(?![a-zA-Z0-9_])' : '');
}
const builtins = [
  'Claude Code',
  'Claude Sonnet',
  'Claude Opus',
  'Claude Haiku',
  'Claude Mythos',
  'Claude Fable',
  'Claude Conjectures',
  'Claude Cowork',
  'Claude',
  'Claude AI',
  'Google Gemini',
  'Gemini',
  'GitHub Copilot',
  'GitHub',
  'YouTube',
  'ChatGPT',
  'OpenAI',
  'Anthropic',
  'Ollama',
  'Codex',
  'Qwen',
].map((term) => ({ term, zh: term, sensitive: true }));
const literal =
  /(?:\x60[^\x60\n]{1,300}\x60|\\\([^\n]{1,500}?\\\)|\\\[[^\n]{1,500}?\\\]|\$\$[^$\n]{1,500}\$\$|\$(?!\s)(?=[^$\n]{0,299}[a-zA-Z\\=])[^$\n]{1,300}(?<!\s)\$(?!\d)|https?:\/\/[^\s<>()]*[^\s<>().。！？!?，,;；:：”’]|(?:\b[\w.-]+@[\w.-]+\.[a-z]{2,}\b))/giu;
const identifiers =
  /(?<![\w@])@[a-z0-9_]{1,30}\b|\b(?:GPT-\d[\w.-]*\w|GPT-\d|v\d+(?:\.\d+){1,3}|Qwen\d+(?:\.\d+)*|Claude\s+\d+(?:\.\d+)*\s+(?:Sonnet|Opus|Haiku))\b/giu;
export function glossary(raw) {
  let entries;
  try {
    entries = parseTerms(raw || '');
  } catch {
    entries = [];
  }
  const rules = [
    ...entries,
    ...builtins.filter((b) => !entries.some((e) => e.term.toLowerCase() === b.term.toLowerCase())),
  ].sort((a, b) => b.term.length - a.term.length || Number(b.sensitive) - Number(a.sensitive));
  const groups = [true, false].map((sensitive) => {
    const list = rules.filter((r) => r.sensitive === sensitive);
    const byTerm = new Map(list.map((r) => [sensitive ? r.term : r.term.toLowerCase(), r.zh]).reverse());
    const regex = list.length
      ? new RegExp(list.map((r) => pattern(r.term)).join('|'), sensitive ? 'gu' : 'giu')
      : null;
    return { regex, lookup: (s) => byTerm.get(sensitive ? s : s.toLowerCase()) };
  });
  return (text, literals = []) => {
    const hits = [];
    const collect = (regex, value, rank) => {
      if (!regex) return;
      for (const m of text.matchAll(regex)) {
        const zh = value(m[0]);
        if (zh) hits.push({ start: m.index, end: m.index + m[0].length, zh, rank });
      }
    };
    if (literals.length) collect(new RegExp(literals.map(escape).join('|'), 'gu'), (s) => s, 0);
    collect(literal, (s) => s, 0);
    for (const g of groups) collect(g.regex, g.lookup, 1);
    collect(identifiers, (s) => s, 1);
    if (!hits.length) return null;
    hits.sort((a, b) => a.start - b.start || a.rank - b.rank || b.end - a.end);
    let end = 0;
    const parts = [],
      values = [];
    for (const h of hits) {
      if (h.start < end) continue;
      parts.push(text.slice(end, h.start));
      values.push(h.zh);
      end = h.end;
    }
    parts.push(text.slice(end));
    const join = (pieces) => pieces.map((p, i) => p + (values[i] || '')).join('');
    const fixed = !parts.some((s) => /[a-z]|[\u3040-\u30ff]/i.test(s)) ? join(parts) : '';
    const prefix = /HJ\d+X/i.test(text) ? 'HJZ' : 'HJ';
    const masked = parts.map((p, i) => p + (i < values.length ? '⟦' + prefix + i + 'X⟧' : '')).join('');
    function restore(translated) {
      const used = new Set();
      // Some offline packs normalize punctuation and widen the marker's digits.
      const normalized = translated.replace(
        /[⟦【［](?:\s*[ＨH]\s*[ＪJ]\s*[ＺZ]?\s*[０-９\d]+\s*[ＸX]\s*)[⟧】］]/giu,
        (s) => '⟦' + s.slice(1, -1).normalize('NFKC').replace(/\s/g, '') + '⟧',
      );
      const output = normalized.replace(
        new RegExp('⟦\\s*' + prefix + '\\s*(\\d+)\\s*X\\s*⟧', 'gi'),
        (m, k) => {
          const i = Number(k);
          if (i >= values.length || used.has(i)) return m;
          used.add(i);
          return values[i];
        },
      );
      if (used.size === values.length && !/⟦\s*HJZ?\s*\d+\s*X\s*⟧/i.test(output)) return output;
    }
    // Some language packs rewrite punctuation inside markers. Never display broken markers.
    async function translate(run) {
      if (fixed) return fixed;
      const full = restore(await run(masked));
      if (full) return full;
      const out = [];
      for (const part of parts) {
        const value = part.trim();
        if (/[a-z]{2}|[\u3040-\u30ff]/i.test(value)) {
          const translated = await run(value);
          out.push(part.replace(value, () => translated));
        } else out.push(part);
      }
      return join(out);
    }
    return { fixed, masked, restore, translate };
  };
}

export function translateWith(protect, text, run, literals) {
  const plan = protect(text, literals);
  return plan ? plan.translate(run) : run(text);
}
