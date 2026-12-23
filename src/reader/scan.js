import { skip, norm, source, heading, candidates, strong, nested, controls, regions } from './rules.js';
import { yieldUI } from './dom.js';
const inline = 'code,kbd,samp,math,.katex,mjx-container,[role=math],.MathJax';
function original(el, literals) {
  if (el.childNodes.length === 1 && el.firstChild.nodeType === 3) return norm(el.firstChild.nodeValue);
  const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  const seen = new Set();
  let t = '',
    n;
  while ((n = walk.nextNode())) {
    const p = n.parentElement;
    const island = p !== el && p.closest(inline);
    if (island && el.contains(island)) {
      if (island.parentElement.closest(skip) || !island.checkVisibility({ visibilityProperty: true }))
        continue;
      if (!seen.has(island)) {
        seen.add(island);
        const raw = norm(
          island.querySelector('annotation[encoding="application/x-tex"]')?.textContent ||
            island.getAttribute('aria-label') ||
            island.textContent,
        );
        if (raw) {
          t += raw;
          literals?.push(raw);
        }
      }
      continue;
    }
    if (
      p !== el &&
      (p.closest(skip) || !p.checkVisibility({ visibilityProperty: true, opacityProperty: true }))
    )
      continue;
    if (n.previousSibling?.localName === 'br') t += ' ';
    t += n.nodeValue;
  }
  return norm(t);
}
function read(el) {
  if (
    !el.isConnected ||
    el.closest(skip) ||
    el.isContentEditable ||
    !el.checkVisibility({ visibilityProperty: true, opacityProperty: true })
  )
    return;
  const rect = el.getBoundingClientRect();
  if (rect.width < 4 || rect.height < 4 || rect.right <= 0) return;
  const literals = [];
  const text = original(el, literals);
  if (text.length > 15000 || literals.length > 128) return;
  const lang = source(literals.reduce((s, x) => s.replace(x, ''), text));
  if (!lang) return;
  const title = !!el.closest(heading);
  const block =
    !el.matches('button,[role=button]') &&
    ((title && text.length > 20) ||
      (el.matches('p,li,blockquote,dd,figcaption,[data-testid=tweetText]') && text.length > 26) ||
      text.length > (lang === 'ja' ? 24 : 74));
  const priority =
    rect.bottom < 0 ? -rect.bottom : rect.top > window.innerHeight ? rect.top - window.innerHeight : 0;
  return { el, text, lang, block, title, priority, literals };
}
function roots() {
  const main = [...document.querySelectorAll('main,[role="main"]')].filter(
    (el) => el.getClientRects().length,
  );
  return main.length ? main : [document.body];
}
// Index structural units in short slices. Text and layout reads are deferred until intersection.
async function scan(job, root, visit) {
  if (!root?.isConnected || root.closest(skip)) return;
  const list = root.querySelectorAll(candidates);
  let parent,
    since = Date.now();
  for (let i = -1; i < list.length; i++) {
    if (i % 48 === 0 && Date.now() - since >= 6) {
      await yieldUI();
      since = Date.now();
    }
    if (job.controller.signal.aborted) return;
    const el = i === -1 ? root : list[i];
    if (parent?.contains(el)) continue;
    if (!el.matches(candidates) || el.closest(skip) || el.isContentEditable) continue;
    if (
      !el.matches(strong + ',a,button') &&
      ![...el.childNodes].some((n) => n.nodeType === 3 && /[A-Za-z\u3041-\u30fa]/.test(n.nodeValue))
    )
      continue;
    if (
      el.querySelector(nested) ||
      (!el.matches('p,blockquote,figcaption,[data-testid=tweetText]') &&
        el.querySelector(controls + ',' + regions))
    )
      continue;
    if (
      el.matches(heading + ',dt,dd') &&
      el.children.length === 1 &&
      el.firstElementChild.matches('a') &&
      ![...el.childNodes].some((n) => n.nodeType === 3 && n.nodeValue.trim())
    )
      continue;
    if (el.querySelector('.tab-translation-translated-content-wrapper,immersive-translate-target-wrapper'))
      continue;
    parent = el;
    visit(el);
  }
}

export { original, read, roots, scan };
