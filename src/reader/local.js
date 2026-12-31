import { roots, scan, original, read } from './scan.js';
import { frame, yieldUI } from './dom.js';
import { labels, releaseTitle, own, candidates, skip } from './rules.js';
import { translateWith } from '../shared/glossary.js';
import { localSegments, splitText } from './segments.js';
import { createTranslator, needsGesture, remember, translateLocal } from '../shared/translation.js';

// A local job owns observers, language packs and queues. Aborting the job releases them together.
export async function doLocal(job, { update, problem, view, cache, tell, protect }) {
  const { painted, drop, flush, enqueue } = view;
  const { signal } = job.controller;
  const queue = new Set(),
    dirty = new Map(),
    priority = new Set(),
    blocked = new Set(),
    waiting = new Map(),
    engines = new Map();
  let issue = '',
    errors = 0,
    timer,
    io,
    obs,
    scopes,
    running = false;
  const readingNotice = () => (view.display === 'zh' ? '本地翻译 · 仅中文' : '本地双语阅读');
  signal.addEventListener(
    'abort',
    () => {
      io?.disconnect();
      obs?.disconnect();
      clearTimeout(timer);
      for (const engine of engines.values())
        engine.then(
          (t) => t.destroy(),
          () => {},
        );
    },
    { once: true },
  );
  const language = (lang) => (lang === 'ja' ? '日文' : '英文');
  async function engine(lang, clicked = false) {
    if (engines.has(lang)) return engines.get(lang);
    const init = createTranslator(lang, signal, {
      preparing: () => update({ notice: '正在准备' + language(lang) + '语言包…' }),
      progress: (loaded) => {
        if (!signal.aborted && loaded < 1)
          update({ notice: '下载' + language(lang) + '语言包 · ' + Math.round(100 * loaded) + '%' });
      },
    });
    engines.set(lang, init);
    try {
      return await init;
    } catch (e) {
      if (signal.aborted) throw e;
      engines.delete(lang);
      blocked.add(lang);
      if (!clicked && needsGesture(e)) {
        issue = '请在网页右下角启用' + language(lang) + '翻译';
        tell('首次使用需下载' + language(lang) + '语言包', async () => {
          if (signal.aborted) return;
          issue = '';
          update({ busy: true, error: '', notice: '准备语言包…' }, true);
          try {
            await engine(lang, true);
            if (signal.aborted) return;
            blocked.delete(lang);
            for (const el of waiting.get(lang) || []) queue.add(el);
            waiting.delete(lang);
            pump();
          } catch {
            problem(job, '语言包不可用，请检查 Chrome 后重试');
          }
        });
      } else issue = language(lang) + '语言包不可用，可改用 Codex 精译';
      throw e;
    }
  }
  let modelFailed = false;
  async function localPart(p) {
    const { text, lang, el, literals } = p;
    const exact = protect(text, literals)?.fixed;
    if (exact) return (p.preferred = exact);
    const title = releaseTitle(text);
    if (title) return title;
    const known = labels.get(text.toLowerCase());
    if (
      known &&
      (p.title || el.closest('a,button,dt,dd') || (el.closest('header') && el.querySelector('a')))
    )
      return known;
    async function sentence(part) {
      const useModel = job.model && !modelFailed;
      const key = useModel ? job.model + '\n' + part : part;
      const memo = useModel ? cache.model : cache.local;
      const cacheKey = literals.length ? JSON.stringify([key, literals]) : key;
      if (memo.has(cacheKey)) return memo.get(cacheKey);
      const run = async (value) => {
        signal.throwIfAborted();
        if (useModel) {
          const translated = [];
          for (const segment of splitText(value))
            translated.push(await translateLocal(job.model, segment, signal));
          return translated.join('');
        }
        if (blocked.has(lang)) throw Error('blocked');
        const tr = await engine(lang);
        signal.throwIfAborted();
        // Retry a transient engine failure once. Never repeat a model request or start
        // a second language-pack download, and skip text that has already changed.
        for (let attempt = 0; ; attempt++) {
          try {
            const result = await tr.translate(value, { signal });
            if (!result?.trim()) throw Error('空译文');
            return result;
          } catch (err) {
            if (attempt || signal.aborted || needsGesture(err) || !el.isConnected || dirty.has(el))
              throw err;
            await yieldUI();
            signal.throwIfAborted();
          }
        }
      };
      try {
        const zh = await translateWith(protect, part, run, literals);
        signal.throwIfAborted();
        remember(memo, cacheKey, zh);
        return zh;
      } catch (e) {
        if (!useModel || signal.aborted) throw e;
        modelFailed = true;
        issue = '本机模型未就绪，已改用 Chrome 翻译';
        return sentence(part);
      }
    }
    // Keep context for a generative model; Chrome can reuse individual edited sentences.
    if (job.model && !modelFailed) return sentence(text);
    const result = [];
    for (const part of localSegments(text, literals)) {
      if (signal.aborted || !el.isConnected || dirty.has(el)) return;
      result.push(await sentence(part));
    }
    return result.join('');
  }
  async function pump() {
    if (signal.aborted || running) return;
    running = true;
    update({ busy: true, notice: '正在翻译可见正文…' });
    // Only one outstanding call per local model. A scroll can reprioritize pending items.
    let since = Date.now();
    while (!signal.aborted && queue.size) {
      const el = priority.values().next().value || queue.values().next().value;
      queue.delete(el);
      priority.delete(el);
      if (Date.now() - since > 7) {
        await yieldUI();
        since = Date.now();
        if (signal.aborted) return;
      }
      if (dirty.has(el)) continue;
      const p = read(el);
      if (!p) continue;
      const old = painted.get(el);
      if (old?.host.isConnected && old.engine === 'local' && old.model === job.model && old.text === p.text)
        continue;
      try {
        const zh = await localPart(p);
        if (signal.aborted) return;
        if (zh && !dirty.has(el)) enqueue(job, p, zh, 'local');
      } catch {
        if (signal.aborted) return;
        if (blocked.has(p.lang)) {
          if (!waiting.has(p.lang)) waiting.set(p.lang, new Set());
          waiting.get(p.lang).add(el);
        } else errors++;
      }
    }
    running = false;
    if (!signal.aborted)
      frame(() => {
        if (signal.aborted || running) return;
        flush(job);
        const error = issue || (errors ? '部分段落翻译失败，请重新开启' : '');
        update({ busy: false, error, notice: painted.size ? readingNotice() : '等待英文或日文正文' }, true);
      });
  }
  async function observe() {
    if (!job.model && (!window.isSecureContext || !('Translator' in globalThis)))
      return problem(job, '此页无法使用 Chrome 翻译，请检查 HTTPS 和翻译引擎');
    const monitored = new Set();

    io = new IntersectionObserver(
      (entries) => {
        if (signal.aborted) return;
        for (const e of entries) {
          const el = e.target;
          if (!monitored.has(el)) continue;
          if (!e.isIntersecting) {
            queue.delete(el);
            priority.delete(el);
            continue;
          }
          const r = e.boundingClientRect;
          const near = !r || (r.top < window.innerHeight && r.bottom > 0);
          queue.add(el);
          if (near) priority.add(el);
          else priority.delete(el);
        }
        if (queue.size) pump();
      },
      { rootMargin: '550px 0px 1000px 0px' },
    );
    const watch = (el) => {
      if (monitored.has(el)) return;
      monitored.add(el);
      io.observe(el);
    };
    function forget(el) {
      monitored.delete(el);
      dirty.delete(el);
      for (const set of waiting.values()) set.delete(el);
      queue.delete(el);
      priority.delete(el);
      io.unobserve(el);
      job.writes.delete(el);
      if (painted.has(el)) drop(el);
    }
    function parentUnit(node) {
      for (let el = node; el && el !== document.body; el = el.parentElement)
        if (monitored.has(el)) return el;
    }
    // Coalesce a burst per paragraph. A streaming paragraph cannot delay a new
    // paragraph beside it. Bound the wait even if the stream never pauses.
    function mark(node) {
      const now = Date.now();
      const since = dirty.get(node)?.since ?? now;
      dirty.set(node, { since, due: Math.min(since + 900, now + 140) });
    }
    function schedule(delay) {
      if (!timer && !signal.aborted) timer = setTimeout(patch, delay);
    }
    async function patch() {
      timer = null;
      if (signal.aborted) return;
      const now = Date.now(),
        ready = new Set();
      let next = Infinity;
      for (const [node, { due }] of dirty) {
        if (due > now) {
          next = Math.min(next, due);
          continue;
        }
        dirty.delete(node);
        ready.add(node);
      }
      if (next !== Infinity) schedule(next - now);
      for (const node of ready) {
        if (signal.aborted) return;
        if (!node.isConnected || dirty.has(node)) continue;
        const el = parentUnit(node);
        if (el) {
          const old = painted.get(el);
          if (old?.host.isConnected && original(el) === old.text) continue;
          forget(el);
          await scan(job, el, watch);
        } else {
          let ancestor = node.parentElement;
          while (ancestor && !ready.has(ancestor)) ancestor = ancestor.parentElement;
          if (!ancestor) await scan(job, node, watch);
        }
      }
      if (!signal.aborted) update();
    }
    const relevant = (el) => !scopes.length || scopes.some((r) => r.contains(el));
    scopes = roots();
    obs = new MutationObserver((records) => {
      if (signal.aborted) return;
      for (const r of records) {
        const t = r.target.nodeType === 1 ? r.target : r.target.parentElement;
        if (
          !t ||
          (t.closest(skip) && !t.closest('code,kbd,samp,math,.katex,mjx-container,[role=math],.MathJax'))
        )
          continue;
        if (r.type === 'characterData') {
          if (relevant(t)) mark(parentUnit(t) || t);
          continue;
        }
        let changed = false,
          removed = false;
        for (const node of r.removedNodes) {
          if (node.nodeType === 1) {
            if (node.matches(own)) continue;
            if (monitored.has(node)) forget(node);
            for (const child of node.querySelectorAll(candidates)) if (monitored.has(child)) forget(child);
          }
          if (node.nodeType !== 8) removed = true;
        }
        if (scopes.some((root) => !root.isConnected)) scopes = roots();
        if (!relevant(t) && !scopes.some((root) => t.contains(root))) continue;
        for (const n of r.addedNodes) {
          if (n.nodeType === 1 && !n.matches(skip)) {
            if (relevant(n)) mark(parentUnit(t) || n);
            else for (const root of scopes) if (n.contains(root)) mark(root);
            changed = true;
          } else if (n.nodeType === 3 && n.nodeValue.trim()) mark(parentUnit(t) || t);
        }
        if (removed && !changed && monitored.has(t)) mark(t);
      }
      if (dirty.size) schedule(140);
    });
    obs.observe(document.body, { subtree: true, childList: true, characterData: true });
    for (const root of scopes) await scan(job, root, watch);
    if (!signal.aborted && !running)
      update({
        busy: false,
        notice: painted.size ? readingNotice() : monitored.size ? '等待可见段落' : '等待英文或日文正文',
      });
  }

  return observe();
}
