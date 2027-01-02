import { createTranslator } from './shared/translation.js';
import { glossary } from './shared/glossary.js';
const examples = {
  en: 'The last train leaves at 8:30 tonight.',
  ja: '今夜の最終電車は8時半に出発します。',
};

// A real translation task even on a new tab. No external sample or active
// tab data is necessary. Merely opening this view never installs a pack.
export function startTrial() {
  const el = (id) => document.getElementById(id);
  const toggle = el('trialToggle'),
    panel = el('trial'),
    run = el('trialRun');
  const result = el('trialResult'),
    help = el('trialHelp');
  const langs = [...panel.querySelectorAll('[data-lang]')];
  let lang = 'en',
    job,
    standalone = false;
  const cache = new Map();
  function ready(text) {
    result.textContent = text;
    run.hidden = true;
    help.textContent = '翻译成功 · 这句话由 Chrome 在本机翻译。';
  }
  function begin() {
    job?.abort();
    job = new AbortController();
    return job.signal;
  }
  function unsupported() {
    help.textContent = '此设备未提供该语种的本机翻译。请在设置中检查语言包或切换引擎。';
    run.disabled = false;
    run.textContent = '查看翻译引擎';
    run.onclick = () => chrome.tabs.create({ url: chrome.runtime.getURL('options.html#models') });
  }
  async function choose(code) {
    const signal = begin();
    lang = code;
    langs.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lang === code)));
    const sample = el('trialText');
    sample.textContent = examples[lang];
    sample.lang = lang;
    if (cache.has(lang)) return ready(cache.get(lang));
    result.textContent = '';
    help.textContent = '只翻译这句示例，不读取网页，不使用 Codex。';
    run.disabled = true;
    run.hidden = false;
    run.textContent = '正在检查语言包…';
    try {
      const state = await Translator.availability({ sourceLanguage: lang, targetLanguage: 'zh' });
      if (signal.aborted) return;
      if (state === 'unavailable') return unsupported();
      run.disabled = false;
      run.textContent =
        state === 'available'
          ? '试译这句话'
          : state === 'downloading'
            ? '查看下载进度'
            : '下载语言包并试译';
      run.onclick = translate;
    } catch {
      if (!signal.aborted) unsupported();
    }
  }
  async function translate() {
    const signal = begin(),
      code = lang;
    let model;
    run.disabled = true;
    run.textContent = '翻译中…';
    try {
      model = await createTranslator(code, signal, {
        preparing: () => {
          run.textContent = '准备语言包…';
          help.textContent = '首次需要联网下载。完成前请保持弹窗打开。';
        },
        progress: (n) => {
          if (!signal.aborted) run.textContent = '下载中 · ' + Math.round(n * 100) + '%';
        },
      });
      const plan = glossary((await chrome.storage.local.get('hjTerms')).hjTerms)(examples[code]);
      signal.throwIfAborted();
      const convert = (text) => model.translate(text, { signal });
      const text = await (plan ? plan.translate(convert) : convert(examples[code]));
      if (signal.aborted) return;
      if (!text?.trim()) throw Error();
      cache.set(code, text);
      ready(text);
    } catch {
      if (signal.aborted) return;
      help.textContent = '试译没有完成，请检查 Chrome 语言包和网络后重试。';
      run.textContent = '重试';
      run.disabled = false;
    } finally {
      model?.destroy();
    }
  }
  function show(on) {
    panel.hidden = !on;
    document.querySelector('main').hidden = on;
    toggle.textContent = on ? '返回' : '试译一句';
    toggle.setAttribute('aria-expanded', String(on));
    if (on) choose(lang);
    else {
      job?.abort();
      toggle.focus();
    }
  }
  for (const b of langs) b.onclick = () => choose(b.dataset.lang);
  toggle.onclick = () => show(panel.hidden);
  el('trialExit').onclick = () => show(false);
  window.addEventListener('keydown', (e) => {
    if (!standalone && !panel.hidden && e.key === 'Escape') {
      e.preventDefault();
      show(false);
    }
  });
  window.addEventListener('pagehide', () => job?.abort(), { once: true });
  return () => {
    standalone = true;
    el('host').textContent = '在这里试译一句';
    el('trialExit').hidden = toggle.hidden = true;
    show(true);
  };
}
