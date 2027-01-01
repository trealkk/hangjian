import { clean } from './text.js';
import { at, language, selectCues } from './batch.js';
import {
  createTranslator,
  needsGesture,
  remember,
  translateLocal,
  translateCaptions,
} from '../shared/translation.js';
import { translateWith } from '../shared/glossary.js';
export function createScheduler(live) {
  function store(s, map, text, result) {
    const line = clean(result);
    if (!line) {
      if (map === s.refined) s.rejected.add(text);
      else (s.invalid ??= new Set()).add(text);
      return;
    }
    const evicted = remember(map, text, line);
    s.transcript?.change(text);
    if (evicted) s.transcript?.change(evicted);
    s.revision++;
  }
  function warn(s, msg) {
    if (!live(s) || s.warning === msg) return;
    s.warning = msg;
    s.view.notice(msg);
  }
  async function quick(s, text, preview = false) {
    if (!text || s.invalid?.has(text) || s.fast.has(text) || s.refined.has(text) || !language(text)) return;
    const lang = language(text);
    const plan = s.protect(text);
    if (plan?.fixed) {
      store(s, s.fast, text, plan.fixed);
      if (text === s.current) s.view.paint();
      s.transcript?.update();
      return;
    }
    if (s.disabled.has(lang)) return;
    if (s.busy) {
      if (!preview && text !== s.pending) {
        s.next = text;
        if (s.prefetching) s.quickTask?.abort();
      }
      return;
    }
    s.busy = true;
    s.pending = text;
    s.prefetching = preview;
    const task = (s.quickTask = new AbortController());
    const signal = task.signal;
    try {
      if (!isSecureContext || !('Translator' in globalThis)) throw Error('Chrome 本地翻译不可用');
      let tr = s.models.get(lang);
      if (!tr) {
        tr = await createTranslator(lang, s.ctrl.signal, {
          preparing: () => {
            if (live(s)) s.view.notice('正在准备 Chrome 语言包…');
          },
        });
        if (!live(s)) {
          tr.destroy();
          return;
        }
        s.models.set(lang, tr);
      }
      if (signal.aborted) return;
      const run = (t) => tr.translate(t, { signal });
      const value = await (plan ? plan.translate(run) : run(text));
      if (!live(s) || signal.aborted) return;
      store(s, s.fast, text, value);
      if (s.current === text) s.view.paint();
      s.transcript?.update();
    } catch (e) {
      if (!live(s) || signal.aborted) return;
      if (!s.models.has(lang)) s.disabled.add(lang);
      warn(
        s,
        needsGesture(e) ? '请在 Hangjian 设置里下载语言包' : 'Chrome 本地翻译暂不可用，等待时保留原字幕',
      );
    } finally {
      s.busy = false;
      s.pending = null;
      s.quickTask = null;
      if (live(s) && s.next) {
        const next = s.next;
        s.next = null;
        if (next === s.current) quick(s, next);
      } else if (s.fast.has(text)) prepareNext(s);
    }
  }
  function prepareNext(s) {
    if (!live(s) || s.busy || s.ad || !s.current || s.v.seeking || !s.rows.length) return;
    const time = s.v.currentTime,
      start = at(s.rows, time) + 1;
    for (let i = start; i < Math.min(start + (s.v.playbackRate > 1.3 ? 5 : 3), s.rows.length); i++) {
      const next = s.rows[i],
        text = next.text;
      if (next.at - time > 10 * Math.max(1, s.v.playbackRate || 1)) break;
      if (
        text === s.current ||
        s.invalid?.has(text) ||
        s.fast.has(text) ||
        s.refined.has(text) ||
        !language(text) ||
        s.disabled.has(language(text))
      )
        continue;
      quick(s, text, true);
      break;
    }
  }
  // One refinement at a time. Favor the playhead and a short lookahead over stale requests.
  async function refine(s) {
    if (
      !live(s) ||
      !s.current ||
      !language(s.current) ||
      s.running ||
      s.engine === 'chrome' ||
      s.failed ||
      s.v.seeking ||
      s.v.ended ||
      s.ad
    )
      return;
    const cloud = s.engine === 'hybrid',
      now = Date.now(),
      time = s.v.currentTime;
    if (now < s.retryAt || (s.v.paused && s.startedBatch && s.refined.has(s.current))) return;
    const prepared = new Map();
    const texts = selectCues(s, cloud, time).filter((text) => {
      const plan = s.protect(text);
      prepared.set(text, plan);
      const literal = plan?.fixed;
      if (!literal) return true;
      store(s, s.refined, text, literal);
      return false;
    });
    if (!texts.length) return;
    if (cloud && s.batches >= 12) {
      s.failed = true;
      warn(s, '本轮精译已完成 12 批，继续本地翻译。重新点「译」可再开启。');
      return;
    }
    if (cloud && s.batches && s.rows.length && (!s.current || s.refined.has(s.current)) && texts.length < 5)
      return;
    s.running = true;
    s.startedBatch = true;
    const seq = s.seq,
      controller = (s.batch = new AbortController());
    try {
      if (cloud) {
        s.batches++;
        const plans = texts.map((t) => prepared.get(t));
        const translations = await translateCaptions(
          texts.map((t, i) => plans[i]?.masked || t),
          controller.signal,
        );
        if (!live(s) || seq !== s.seq) return;
        texts.forEach((t, i) => {
          const plan = plans[i];
          const value = plan ? plan.fixed || plan.restore(translations[i]) : translations[i];
          if (value) store(s, s.refined, t, value);
          // Leave Chrome's result in place if the model lost a protected term.
          // Never resubmit the same broken line on every timeupdate.
          else s.rejected.add(t);
        });
      } else {
        const res = await translateWith(s.protect, texts[0], (t) =>
          translateLocal(s.model, t, controller.signal),
        );
        if (!live(s) || seq !== s.seq) return;
        store(s, s.refined, texts[0], res);
      }
      if (seq === s.seq) {
        s.view.paint();
        s.transcript?.update();
      }
    } catch {
      if (live(s) && !controller.signal.aborted) {
        s.failed = true;
        warn(
          s,
          (cloud ? 'Codex 精译暂停' : '本机模型未连接') +
            (s.disabled.size ? '，保留原字幕' : '，继续用 Chrome 本地翻译'),
        );
      }
    } finally {
      s.running = false;
      s.batch = null;
      s.retryAt = controller.signal.aborted
        ? 0
        : Date.now() + (cloud ? (s.rows.length ? 2000 : 10000) : 120);
    }
  }
  return { quick, prepareNext, refine, warn };
}
