import { createTranslator, needsGesture, remember } from '../shared/translation.js';
import { norm, protectedNodes, source, fieldScope, keepBrand } from './rules.js';
import { frame, set } from './dom.js';

const blocked = [protectedNodes, fieldScope, '[aria-hidden=true]'].join(',');
const css = `
:host{color-scheme:light dark}
*{box-sizing:border-box}
aside{--ink:light-dark(#192e27,#eff7f3);--soft:light-dark(#526960,#b6c8c0);--jade:light-dark(#11624e,#96dfc5);--line:light-dark(#dce6e0,#3e514a);
display:flex;flex-direction:column;gap:10px;max-height:min(360px,75dvh);border:1px solid var(--line);border-radius:16px;
padding:12px 16px 16px;background:light-dark(#fcfcf9,#19221f);color:var(--ink);box-shadow:0 12px 48px #0e332226,0 2px 8px #0e33220d;
font:14px/1.55 system-ui,"PingFang SC",sans-serif}
header{display:flex;align-items:center;gap:6px;font-size:12px;color:var(--soft)}
strong{color:var(--jade);font-weight:650;letter-spacing:.02em}
section{overflow:auto;overscroll-behavior:contain;overflow-wrap:anywhere;user-select:text}
small{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden;font-size:13px;color:var(--soft);margin-bottom:8px}
p{font-size:16px;line-height:1.65;margin:0;white-space:pre-wrap}
button{background:none;border:0;border-radius:7px;color:var(--jade);cursor:pointer;font:inherit;padding:5px 8px}
button:hover{background:light-dark(#e2f1ea,#244339)}
button:focus-visible{outline:2px solid var(--jade)}
footer{display:flex;justify-content:flex-start;gap:8px;border-top:1px solid var(--line);padding-top:9px}
footer[hidden]{display:none}
footer button{background:light-dark(#e9f4ef,#244339);font-size:13px;font-weight:550}
footer span{align-self:center;color:var(--soft);font-size:12px}
header button:last-child{color:var(--soft);font-size:18px;line-height:1;margin-right:-6px}
`;
// Deliberately stay within one visible text node. Never pull in a sibling,
// a hidden field or an adjacent paragraph to provide context.
function containingSentence(range, selectedText) {
  const node = range.startContainer;
  if (node.nodeType !== 3 || node !== range.endContainer || node.length > 15000) return;
  if (node.parentElement.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) === false)
    return;
  const start = range.startOffset + (range.toString().match(/^\s*/u)?.[0].length || 0);
  const end = range.startOffset + range.toString().trimEnd().length;
  const segment = new Intl.Segmenter(undefined, { granularity: 'sentence' })
    .segment(node.data)
    .containing(start);
  if (!segment || segment.index + segment.segment.length < end) return;
  const sentence = norm(segment.segment);
  if (sentence.length <= 600 && sentence !== selectedText && source(sentence)) return sentence;
}

// Only inspect a selection on an explicit command. Never read form controls or editable text.
function selected() {
  const selection = window.getSelection?.();
  if (!selection?.rangeCount || selection.isCollapsed || document.activeElement?.closest(blocked)) return;
  const range = selection.getRangeAt(0).cloneRange();
  const parent = (n) => (n.nodeType === 1 ? n : n.parentElement);
  if ([range.startContainer, range.endContainer].some((n) => parent(n)?.closest(blocked))) return;
  const ancestor = parent(range.commonAncestorContainer);
  if (ancestor?.isContentEditable) return;
  if (range.commonAncestorContainer.nodeType === 1) {
    for (const node of ancestor.querySelectorAll(blocked)) if (range.intersectsNode(node)) return;
  }
  const text = norm(selection.toString());
  if (text.length > 3000) return { error: '一次最多选取 3000 个字符' };
  const lang = source(text);
  if (!lang) return { error: '请选择英文或日文正文' };
  return { text, lang, range, sentence: containingSentence(range, text) };
}

export function createSelection({ cache, tell }, preferences) {
  let dismiss;
  function close() {
    dismiss?.();
    dismiss = null;
  }
  function show() {
    close();
    const selection = selected();
    if (!selection?.text) return tell(selection?.error || '请先在网页正文中选中英文或日文');
    const { range, sentence } = selection;
    let text = selection.text;
    const controller = new AbortController();
    const { signal } = controller;
    const host = document.createElement('div');
    host.dataset.hangjianSelection = '';
    host.translate = false;
    set(host, {
      all: 'initial',
      position: 'fixed',
      display: 'block',
      width: 'min(360px, 100vw - 24px)',
      'z-index': '2147483647',
      visibility: 'hidden',
    });
    const root = host.attachShadow({ mode: 'closed' });
    const add = (parent, tag, value = '') => {
      const el = document.createElement(tag);
      el.textContent = value;
      parent.append(el);
      return el;
    };
    add(root, 'style', css);
    const panel = add(root, 'aside');
    panel.lang = 'zh-Hans';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-label', '划词翻译');
    const header = add(panel, 'header');
    add(header, 'strong', '行间');
    const label = add(header, 'span');
    label.style.marginRight = 'auto';
    const action = add(header, 'button'),
      exit = add(header, 'button', '×');
    exit.setAttribute('aria-label', '关闭划词翻译');
    action.hidden = true;
    const body = add(panel, 'section');
    const excerpt = add(body, 'small');
    const result = add(body, 'p', '正在翻译…');
    result.setAttribute('role', 'status');
    const footer = add(panel, 'footer');
    const context = add(footer, 'button', '看整句');
    add(footer, 'span', '仅在本机翻译');
    footer.hidden = !sentence;
    context.onclick = (e) => {
      if (!e.isTrusted || signal.aborted || !sentence || context.disabled) return;
      text = text === selection.text ? sentence : selection.text;
      translate();
    };
    document.body.append(host);
    let pending = false,
      timer;
    function place() {
      pending = false;
      if (signal.aborted) return;
      if (range.collapsed || !range.startContainer.isConnected || !host.isConnected) return close();
      const rect = range.getBoundingClientRect();
      if (rect.bottom < 0 || rect.top > innerHeight) return close();
      const height = host.offsetHeight;
      const below = rect.bottom + 10;
      const top = below + height <= innerHeight - 12 ? below : rect.top - height - 10;
      set(host, {
        left: Math.max(12, Math.min(innerWidth - host.offsetWidth - 12, rect.left)) + 'px',
        top: Math.max(12, Math.min(innerHeight - height - 12, top)) + 'px',
        visibility: 'visible',
      });
    }
    function reposition() {
      if (!pending) {
        pending = true;
        frame(place);
      }
    }
    dismiss = () => {
      controller.abort();
      clearTimeout(timer);
      host.remove();
    };
    exit.onclick = close;
    addEventListener(
      'pointerdown',
      (e) => {
        if (!e.composedPath().includes(host)) close();
      },
      { signal, capture: true },
    );
    addEventListener(
      'keydown',
      (e) => {
        if (e.key === 'Escape') close();
      },
      { signal, capture: true },
    );
    addEventListener('scroll', reposition, { signal, capture: true, passive: true });
    addEventListener('resize', reposition, { signal });
    addEventListener('pagehide', close, { signal });
    place();
    async function translate() {
      let engine;
      clearTimeout(timer);
      context.disabled = true;
      const lang = source(text);
      const full = text !== selection.text;
      label.textContent = (lang === 'ja' ? '日' : '英') + ' → 中 · ' + (full ? '整句' : '本地');
      context.textContent = full ? '返回选词' : '看整句';
      context.setAttribute('aria-pressed', String(full));
      excerpt.textContent = text;
      excerpt.lang = lang;
      excerpt.style.webkitLineClamp = full ? 'unset' : '3';
      body.scrollTop = 0;
      action.hidden = true;
      result.textContent = '正在翻译…';
      try {
        const protect = await preferences();
        signal.throwIfAborted();
        const plan = protect(text);
        let zh = plan?.fixed || cache.local.get(text);
        if (!zh) {
          if (!window.isSecureContext || !('Translator' in globalThis)) throw Error();
          engine = await createTranslator(lang, signal, {
            preparing: () => {
              result.textContent = '正在准备 Chrome 语言包…';
            },
          });
          const run = (t) => engine.translate(t, { signal });
          zh = await (plan ? plan.translate(run) : run(text));
          signal.throwIfAborted();
          if (!zh?.trim()) throw Error();
          remember(cache.local, text, zh);
        }
        result.textContent = keepBrand(text, zh);
        action.textContent = '复制译文';
        action.onclick = async (e) => {
          if (!e.isTrusted || signal.aborted) return;
          try {
            await navigator.clipboard.writeText(result.textContent);
            action.textContent = '已复制';
          } catch {
            action.textContent = '请选中译文复制';
          }
          if (signal.aborted) return;
          clearTimeout(timer);
          timer = setTimeout(() => {
            action.textContent = '复制译文';
          }, 1800);
        };
      } catch (e) {
        if (signal.aborted) return;
        const enable = needsGesture(e);
        result.textContent = enable
          ? '首次使用需要启用 Chrome 语言包。'
          : '本地翻译暂不可用，请检查 Chrome 语言包。';
        action.textContent = enable ? '启用语言包' : '重试';
        action.onclick = (e) => {
          if (e.isTrusted) translate();
        };
      } finally {
        engine?.destroy();
        if (!signal.aborted) {
          context.disabled = false;
          action.hidden = false;
          place();
        }
      }
    }
    translate();
  }
  return { show, close };
}
