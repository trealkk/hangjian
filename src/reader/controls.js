import {
  norm,
  heading,
  controls,
  regions,
  labels,
  protectedNodes,
  primaryTargets,
  cardTitle,
  cardCategory,
  source,
  fonts,
  bars,
  panels,
  isAnthropic,
  keepBrand,
  targets,
  own,
} from './rules.js';
import { frame, set } from './dom.js';
import { translateWith } from '../shared/glossary.js';
import { createTranslator, remember } from '../shared/translation.js';
// Interface translations stay local, including when the article switches to Codex.
// Keep the original text node and event target in place. Only add a sibling or a title.
export function watchControls(localCache, protect) {
  const active = new Map(),
    engines = new Map(),
    visible = new Set(),
    watched = new WeakSet();
  const dirty = new Set(),
    queued = new Map(),
    controller = new AbortController();
  const { signal } = controller;
  let scheduled = false,
    running = false;
  const iconName = (el) => el.getAttribute('aria-label') || el.getAttribute('title') || '';
  const twinHeading = (el) =>
    el.matches(heading) &&
    el.children.length === 2 &&
    el.firstElementChild.matches('div[aria-hidden=true]') &&
    el.lastElementChild.matches('.sr-only,.visually-hidden,[class*="screen-reader-text"]');
  const eligible = (el) =>
    el.matches(controls) ||
    el.closest(regions) ||
    twinHeading(el) ||
    (el.matches('button,a,[role=button],[role=link]') && labels.has(iconName(el).toLowerCase()));
  // Some sites paint a duplicate header over dark sections. Its visible controls are
  // removed from the accessibility tree. Only allow dictionary entries on this copy.
  function mirrorRoot(el) {
    const hidden = el.closest('[aria-hidden=true]');
    if (!hidden) return null;
    const nav = el.closest('nav[aria-label],[role=navigation][aria-label]');
    return nav && hidden.contains(nav) && el.getAttribute('tabindex') === '-1' ? hidden : false;
  }
  function label(el) {
    const mirror = mirrorRoot(el);
    if (
      !el.isConnected ||
      mirror === false ||
      el.closest(protectedNodes) ||
      el.isContentEditable ||
      !eligible(el) ||
      el.querySelector(primaryTargets + ',input,textarea,select,form,[contenteditable]') ||
      !el.checkVisibility({ visibilityProperty: true }) ||
      !el.getClientRects().length
    )
      return;
    if (twinHeading(el)) {
      // Match a single painted line against the screen-reader copy. Leave that copy intact.
      const line = el.firstElementChild;
      const last = line.firstElementChild?.firstChild || line.firstChild;
      const text = norm(el.lastElementChild.textContent),
        known = labels.get(text.toLowerCase());
      if (last?.nodeType === 3 && norm(last.nodeValue) === text && known && line.getClientRects().length)
        return { el, text, last, known };
      return;
    }
    // A single link can wrap a category, date, thumbnail and headline. Translate
    // the headline separately and never concatenate the card's metadata with it.
    const headline = el.querySelector(cardTitle);
    const walker = document.createTreeWalker(headline || el, NodeFilter.SHOW_TEXT);
    let text = '',
      node,
      last;
    while ((node = walker.nextNode())) {
      const p = node.parentElement;
      if (
        !node.nodeValue.trim() ||
        p.closest('[aria-hidden=true]') !== mirror ||
        p.closest(protectedNodes + ',time,[role=status],[role=img],.badge,.material-icons')
      )
        continue;
      if (p !== el && p.closest(cardCategory + ',.card-meta,.card__meta,[data-slot=metadata]')) continue;
      if (p !== el && !p.checkVisibility({ visibilityProperty: true })) continue;
      if (/^\s*[\d+.,↗→↓▾›»‹«…|·]+\s*$/.test(node.nodeValue)) continue;
      text += node.nodeValue;
      last = node;
    }
    text = norm(text);
    if (!text) {
      const old = active.get(el);
      text = norm(
        el.getAttribute('aria-label') || (old?.hint ? old.originalTitle : el.getAttribute('title')) || '',
      );
      // Never treat the accessible description of a picture or a user name as a caption.
      if (!labels.has(text.toLowerCase())) return;
    } else if (!el.matches(controls) && !el.closest(regions)) return;
    if (
      text.length > (headline ? 220 : 96) ||
      (/[\u3400-\u9fff]/.test(text) && !/[\u3041-\u30fa]/.test(text))
    )
      return;
    const known = protect(text)?.fixed || labels.get(text.toLowerCase()),
      lang = source(text);
    if (!known && (mirror || el.matches(cardCategory) || !lang)) return;
    return { el, text, last, lang, known, headline: !!headline };
  }
  function releasePadding(item) {
    if (!item.padding) return;
    const { el, padding } = item;
    if (el.style.getPropertyValue('padding-inline') === padding.applied) {
      if (padding.value) el.style.setProperty('padding-inline', padding.value, padding.priority);
      else el.style.removeProperty('padding-inline');
      if (!padding.hadStyle && el.getAttribute('style') === '') el.removeAttribute('style');
    }
    delete item.padding;
  }
  function undo(el) {
    const item = active.get(el);
    if (!item) return;
    releasePadding(item);
    item.host?.remove();
    if (item.hint && el.getAttribute('title') === item.hint) {
      if (item.originalTitle === null) el.removeAttribute('title');
      else el.setAttribute('title', item.originalTitle);
    }
    active.delete(el);
  }
  function asHint(item) {
    const { el, text, zh } = item;
    releasePadding(item);
    item.host?.remove();
    item.host = null;
    item.originalTitle = el.getAttribute('title');
    item.hint = (item.originalTitle || text) + ' · ' + zh;
    el.setAttribute('title', item.hint);
  }
  function draw(item) {
    const { el, last, zh } = item;
    active.set(el, item);
    if (!last) return asHint(item);
    const host = (item.host = document.createElement('span'));
    host.dataset.hangjianZh = 'ui';
    host.translate = false;
    host.lang = 'zh-Hans';
    host.dir = 'ltr';
    host.className = 'notranslate';
    host.setAttribute('aria-hidden', 'true');
    host.textContent = zh;
    set(host, {
      all: 'unset',
      display: 'inline',
      'font-family': fonts,
      'font-size': 'clamp(11px,.88em,1em)',
      'letter-spacing': 'normal',
      'white-space': zh.length <= 12 ? 'nowrap' : 'normal',
      'word-break': 'normal',
      'text-transform': 'none',
      'line-height': 'inherit',
      'pointer-events': 'none',
      'user-select': 'none',
      opacity: '.84',
      'margin-inline-start': 4 - item.gap + 'px',
    });
    if (item.headline)
      set(host, {
        display: 'block',
        'margin-inline-start': '0',
        'margin-block-start': '.28em',
        'line-height': '1.45',
        'white-space': 'normal',
        'overflow-wrap': 'anywhere',
      });
    last.after(host);
  }
  function limits(item, boxes) {
    const { el } = item,
      chain = [];
    const bar = (item.bar = el.closest(panels) ? null : el.closest(bars));
    for (let p = el; p; p = p.parentElement) {
      if (!boxes.has(p))
        boxes.set(p, {
          width: Math.max(0, p.scrollWidth - p.clientWidth),
          height: Math.max(0, p.scrollHeight - p.clientHeight),
        });
      chain.push(p);
      if (!bar || p === bar || p.matches(panels)) break;
    }
    return chain;
  }
  function clipped({ host, chain }, boxes) {
    if (!host?.isConnected || !host.getClientRects().length) return false;
    // A fixed-height pill may already report overflow from its original padding.
    // Only fall back to a tooltip if our label introduced additional clipping.
    const left = chain.length > 1 ? chain[0].getBoundingClientRect().left : undefined;
    return chain.some((p) => {
      const before = boxes.get(p);
      return (
        (p.clientWidth && p.scrollWidth - p.clientWidth > before.width + 2) ||
        (p.clientHeight && p.scrollHeight - p.clientHeight > before.height + 3) ||
        // Right-aligned flex items may spill out on the left without increasing scrollWidth.
        (left !== undefined && p.clientWidth && p.getBoundingClientRect().left > left + 2)
      );
    });
  }
  function tighten(item) {
    const { el, host } = item;
    if (!host || !item.room) return;
    const value = el.style.getPropertyValue('padding-inline');
    const priority = el.style.getPropertyPriority('padding-inline'),
      hadStyle = el.hasAttribute('style');
    el.style.setProperty('padding-inline', item.room, 'important');
    item.padding = { value, priority, hadStyle, applied: el.style.getPropertyValue('padding-inline') };
    if (isAnthropic && item.text.toLowerCase() === 'try claude') host.textContent = '体验';
  }
  function renderLabels(rows) {
    const ready = [],
      boxes = new Map();
    for (const item of rows) {
      if (!item.zh || item.zh.toLowerCase() === item.text.toLowerCase()) continue;
      if (item.last) {
        const css = getComputedStyle(item.last.parentElement);
        item.gap = css.display.includes('flex') ? parseFloat(css.columnGap) || 0 : 0;
        item.chain = limits(item, boxes);
        if (
          item.bar &&
          item.last.parentElement === item.el &&
          parseFloat(css.paddingInlineStart) >= 12 &&
          parseFloat(css.paddingInlineEnd) >= 10 &&
          css.whiteSpace === 'nowrap'
        ) {
          item.room = item.el.querySelector('svg') ? '8px 6px' : '8px';
        }
      }
      ready.push(item);
    }
    if (!ready.length) return;
    for (const item of ready) draw(item);
    let overflow = ready.filter((item) => clipped(item, boxes));
    const crowded = new Set(overflow.map((item) => item.bar).filter(Boolean));
    if (crowded.size) {
      for (const item of ready) if (crowded.has(item.bar)) tighten(item);
      overflow = ready.filter((item) => clipped(item, boxes));
    }
    for (const item of overflow) asHint(item);
    for (const item of ready) delete item.chain;
  }
  async function translateRemaining() {
    if (running) return;
    running = true;
    while (!signal.aborted && queued.size) {
      const [el, p] = queued.entries().next().value;
      queued.delete(el);
      if (!visible.has(el) || !el.isConnected) continue;
      try {
        if (!engines.has(p.lang)) {
          // Never download a language pack for a navigation label.
          const engine =
            window.isSecureContext && 'Translator' in globalThis
              ? await createTranslator(p.lang, signal, { installedOnly: true })
              : null;
          if (signal.aborted) {
            engine?.destroy();
            return;
          }
          engines.set(p.lang, engine);
        }
        const tr = engines.get(p.lang);
        if (!tr) continue;
        if (!localCache.has(p.text)) {
          const zh = await translateWith(protect, p.text, (part) => tr.translate(part, { signal }));
          if (signal.aborted) return;
          remember(localCache, p.text, zh);
        }
        request(el);
      } catch {
        if (signal.aborted) return;
      }
    }
    running = false;
  }
  function flushLabels() {
    scheduled = false;
    if (signal.aborted) return;
    const rows = [];
    for (const el of dirty) {
      queued.delete(el);
      if (!visible.has(el)) continue;
      const p = label(el),
        prev = active.get(el);
      if (prev && prev.text === p?.text && prev.last === p.last && (prev.hint || prev.host?.isConnected))
        continue;
      undo(el);
      if (!p) continue;
      p.zh = p.known || keepBrand(p.text, localCache.get(p.text) || '');
      if (p.zh) rows.push(p);
      else if (!localCache.has(p.text)) queued.set(el, p);
    }
    dirty.clear();
    renderLabels(rows);
    if (queued.size) translateRemaining();
  }
  function request(el) {
    if (!visible.has(el)) return;
    dirty.add(el);
    if (!scheduled) {
      scheduled = true;
      frame(flushLabels);
    }
  }
  const io = new IntersectionObserver(
    (entries) => {
      if (signal.aborted) return;
      for (const { target: el, isIntersecting } of entries) {
        if (!watched.has(el)) continue;
        if (isIntersecting) {
          visible.add(el);
          request(el);
        } else {
          visible.delete(el);
          queued.delete(el);
        }
      }
    },
    { rootMargin: '140px 0px' },
  );
  function watch(el) {
    if (watched.has(el)) {
      request(el);
      return;
    }
    if (!eligible(el) || el.closest(protectedNodes) || mirrorRoot(el) === false) return;
    watched.add(el);
    io.observe(el);
  }
  function discover(root) {
    if (!root.isConnected || root.closest(protectedNodes)) return;
    if (root.matches(targets)) watch(root);
    for (const el of root.querySelectorAll(targets)) watch(el);
  }
  function forget(el) {
    if (!watched.has(el)) return;
    io.unobserve(el);
    watched.delete(el);
    visible.delete(el);
    dirty.delete(el);
    queued.delete(el);
    undo(el);
  }
  const observer = new MutationObserver((records) => {
    if (signal.aborted) return;
    const roots = new Set();
    for (const r of records) {
      const el = r.target.nodeType === 1 ? r.target : r.target.parentElement;
      if (!el || el.closest(own)) continue;
      if (r.type === 'attributes') {
        if (!el.closest(protectedNodes)) roots.add(el);
        continue;
      }
      let changed = r.type === 'characterData';
      for (const n of r.removedNodes) {
        if (n.nodeType === 1) {
          if (n.matches(own)) continue;
          forget(n);
          for (const sub of n.querySelectorAll(targets)) forget(sub);
        }
        changed = true;
      }
      for (const n of r.addedNodes) {
        if (n.nodeType === 1) {
          if (n.matches(own)) continue;
          roots.add(n);
        }
        changed = true;
      }
      if (changed) {
        const parent = el.closest(targets);
        if (parent) watch(parent);
      }
    }
    for (const root of roots) discover(root);
  });
  observer.observe(document.body, {
    subtree: true,
    childList: true,
    characterData: true,
    attributes: true,
    attributeFilter: [
      'hidden',
      'aria-hidden',
      'aria-expanded',
      'aria-label',
      'open',
      'inert',
      'data-state',
      'role',
    ],
  });
  discover(document.body);
  addEventListener(
    'resize',
    () => {
      for (const el of visible) {
        if (active.get(el)?.last) undo(el);
        request(el);
      }
    },
    { signal },
  );
  return {
    stop() {
      controller.abort();
      observer.disconnect();
      io.disconnect();
      for (const tr of engines.values()) tr?.destroy();
      for (const el of active.keys()) undo(el);
    },
  };
}
