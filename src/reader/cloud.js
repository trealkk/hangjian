import { roots, scan, read } from './scan.js';
import { splitText } from './segments.js';
import { remember, translateArticle } from '../shared/translation.js';
export async function doCloud(job, { update, problem, view, cache }) {
  const { enqueue, flush } = view;
  const parts = [];
  for (const root of roots())
    await scan(job, root, (el) => {
      const p = read(el);
      if (p) parts.push(p);
    });
  if (job.controller.signal.aborted) return;
  if (!parts.length) return problem(job, '没有找到可精译的英文或日文正文');
  const memo = cache.codex,
    uniq = new Set(),
    groups = [];
  let batch = [],
    size = 0;
  // Prioritize the visible area for multi-batch pages. Never send future DOM changes.
  parts.sort((a, b) => a.priority - b.priority);
  for (const part of parts) {
    part.keys = splitText(part.text);
    for (const k of part.keys) {
      if (memo.has(k) || uniq.has(k)) continue;
      uniq.add(k);
      if (batch.length === 36 || size + k.length > 9800) {
        groups.push(batch);
        batch = [];
        size = 0;
      }
      batch.push(k);
      size += k.length;
    }
  }
  if (batch.length) groups.push(batch);
  const showReady = () => {
    for (const p of parts) {
      if (!p.done && p.keys.every((k) => memo.has(k))) {
        p.done = true;
        enqueue(job, p, p.keys.map((k) => memo.get(k)).join(''), 'codex');
      }
    }
  };
  showReady();
  const limit = Math.min(3, groups.length);
  for (let i = 0; i < limit; i++) {
    if (job.controller.signal.aborted) return;
    update(
      { busy: true, notice: 'Codex 精译中' + (limit > 1 ? ' · ' + (i + 1) + ' / ' + limit : '') },
      true,
    );
    const result = await translateArticle(groups[i], job.controller.signal);
    if (job.controller.signal.aborted) return;
    result.forEach((v, j) => remember(memo, groups[i][j], v));
    showReady();
  }
  if (job.controller.signal.aborted) return;
  flush(job);
  const more = groups.length > limit;
  update({ busy: false, more, notice: more ? '可继续精译后续段落' : 'Codex 精译完成' }, true);
}
