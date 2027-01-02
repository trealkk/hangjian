import { translateCaptions, remember } from '../shared/translation.js';
import { language } from './batch.js';
import { clean } from './text.js';

// A speech review freezes exactly one excerpt. A later ASR hypothesis, seek or
// video change must never silently substitute text in an approved request.
export function previewLine(s) {
  if (!s.speech || s.review?.pending) return;
  const text = s.current || s.recent.at(-1);
  if (!text || !language(text)) return;
  s.review = {
    id: crypto.randomUUID(),
    text,
    local: s.fast.get(text) || '',
    result: s.refined.get(text) || s.protect(text)?.fixed || '',
  };
}
export function cancelReview(s) {
  if (!s.review) return;
  if (s.review.pending) s.batch?.abort();
  s.review = null;
}
export async function reviewLine(s, id, live) {
  const row = s.review;
  if (!live(s) || !s.speech || !row || row.id !== id || row.pending || row.result || s.engine !== 'chrome')
    return;
  row.pending = true;
  row.error = '';
  const plan = s.protect(row.text);
  const job = (s.batch = new AbortController());
  try {
    const [value] = await translateCaptions([plan?.masked || row.text], job.signal);
    if (!live(s) || s.review !== row || job.signal.aborted) return;
    const zh = clean(plan ? plan.restore(value) : value);
    if (!zh) throw Error('invalid translation');
    row.result = zh;
    const evicted = remember(s.refined, row.text, zh);
    s.transcript?.change(row.text);
    if (evicted) s.transcript?.change(evicted);
    s.revision++;
    s.transcript?.update();
    if (s.current === row.text) s.view.paint();
  } catch {
    if (live(s) && s.review === row && !job.signal.aborted) row.error = '精译未完成，已保留本机译文';
  } finally {
    if (s.batch === job) s.batch = null;
    row.pending = false;
  }
}
