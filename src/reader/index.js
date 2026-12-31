import { glossary } from '../shared/glossary.js';
import { createLayout } from './layout.js';
import { createToast } from './toast.js';
import { createSelection } from './selection.js';
import { watchControls } from './controls.js';
import { doLocal } from './local.js';
import { doCloud } from './cloud.js';
import { base, normalize, readingStyle } from '../shared/settings.js';

function mountReader() {
  const cache = { local: new Map(), codex: new Map(), model: new Map() };
  let config = base;
  const subscribers = new Set();
  const hint = '点 Chrome 翻译图标，切回原文';
  const google = () =>
    document.documentElement.matches('.translated-ltr,.translated-rtl') ||
    (document.documentElement.lang.startsWith('zh') && !!document.querySelector('font > font'));
  let current,
    interfaceReader,
    activated = false,
    notifyTimer,
    lastBadge = '',
    sequence = 0;
  const view = createLayout(update);
  const { tell, clearToast } = createToast(stop);
  let protect = glossary();
  const services = {
    get protect() {
      return protect;
    },
    view,
    cache,
    tell,
    update,
    problem,
  };
  const { switchStyle } = view;
  const selection = createSelection(services, async () => {
    await prefs;
    return protect;
  });
  const fresh = () => ({ mode: 'off', busy: false, count: 0, more: false, notice: '', error: '' });
  let state = fresh();
  function snapshot() {
    const blocked = google();
    return { ...state, ...view.counts, style: view.style, blocked, notice: blocked ? hint : state.notice };
  }
  function announce() {
    clearTimeout(notifyTimer);
    notifyTimer = null;
    if (subscribers.size) {
      const info = snapshot();
      for (const port of subscribers)
        try {
          port.postMessage(info);
        } catch {
          subscribers.delete(port);
        }
    }
    const badge = state.error ? '!' : state.busy ? '…' : state.count ? '✓' : '';
    const title = 'Hangjian · ' + (state.error || state.notice || '双语阅读');
    if (lastBadge === badge + title) return;
    lastBadge = badge + title;
    try {
      chrome.runtime.sendMessage({ type: 'badge', text: badge, title }).catch(() => {});
    } catch {}
  }
  function update(patch = {}, instant = false) {
    Object.assign(state, patch, { count: view.painted.size });
    if (instant) announce();
    else if (!notifyTimer) notifyTimer = setTimeout(announce, 80);
  }
  function cancelJob() {
    clearToast();
    if (!current) return;
    const job = current;
    current = null;
    job.controller.abort();
    job.writes.clear();
  }
  function stop() {
    sequence++;
    selection.close();
    cancelJob();
    interfaceReader?.stop();
    interfaceReader = null;
    view.reset();
    state = fresh();
    update({}, true);
  }
  function problem(job, msg) {
    if (current !== job) return;
    update({ busy: false, error: msg, notice: '' }, true);
    if (!subscribers.size) tell(msg);
  }
  async function start(mode) {
    const intent = ++sequence;
    await prefs;
    if (intent !== sequence) return;
    if (google()) {
      if (!subscribers.size) tell(hint);
      return;
    }
    cancelJob();
    const model = mode === 'local' && config.localEngine === 'ollama' ? config.model : '';
    const job = { mode, model, controller: new AbortController(), writes: new Map() };
    current = job;
    state = { ...state, mode, busy: true, notice: '正在识别正文…', more: false, error: '' };
    update({}, true);
    try {
      interfaceReader ??= watchControls(cache.local, protect);
      if (mode === 'local') await doLocal(job, services);
      else await doCloud(job, services);
    } catch (e) {
      problem(job, mode === 'codex' ? e.message : '无法读取正文，请刷新网页');
    }
  }
  const prefs = chrome.storage.local
    .get(['quiet', 'readingStyle', 'hjConfig', 'hjTerms'])
    .then((p) => {
      config = normalize(p.hjConfig);
      protect = glossary(p.hjTerms);
      view.setDisplay(config.display);
      switchStyle(readingStyle(p));
    })
    .catch(() => {});
  chrome.storage.onChanged?.addListener((changes, area) => {
    if (area === 'local' && changes.hjTerms) {
      selection.close();
      protect = glossary(changes.hjTerms.newValue);
      Object.values(cache).forEach((map) => map.clear());
      if (current) {
        // A glossary edit never authorizes a new cloud request.
        stop();
        start('local');
      }
    }
    if (area === 'local' && changes.readingStyle) switchStyle(changes.readingStyle.newValue);
    if (area === 'local' && changes.hjConfig) {
      const old = config;
      config = normalize(changes.hjConfig.newValue);
      view.setDisplay(config.display);
      if (
        current?.mode === 'local' &&
        (old.localEngine !== config.localEngine ||
          (config.localEngine === 'ollama' && old.model !== config.model))
      )
        start('local');
    }
  });
  chrome.runtime.onConnect?.addListener((port) => {
    if (port.name !== 'hj-status' || port.sender?.id !== chrome.runtime.id || port.sender.tab) return;
    subscribers.add(port);
    port.onDisconnect.addListener(() => subscribers.delete(port));
    port.postMessage(snapshot());
  });
  chrome.runtime.onMessage.addListener((msg, sender, respond) => {
    if (sender.id !== chrome.runtime.id || sender.tab || !msg.hj) return;
    if (msg.hj === 'selection') {
      selection.show();
      respond({ ok: true });
      return;
    }
    if (msg.hj !== 'status') activated = true;
    if (msg.hj === 'toggle') {
      if (current) stop();
      else start('local');
    }
    if (msg.hj === 'stop') stop();
    if (msg.hj === 'style') switchStyle(msg.value);
    if (msg.hj === 'local' || msg.hj === 'codex') start(msg.hj);
    respond(snapshot());
  });
  globalThis.__hangjianReader = {
    auto: async () => {
      await prefs;
      if (!activated && !current) start('local');
    },
  };
  addEventListener('pagehide', () => {
    if (current?.mode === 'codex' && state.busy) stop();
  });
}
if (!globalThis.__hangjianReader) mountReader();
