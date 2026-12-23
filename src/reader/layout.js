import { fonts, marker, norm, keepBrand, releaseTitle, strong, skip } from './rules.js';
import { frame, set } from './dom.js';
import { original } from './scan.js';
import { createCardRows } from './cards.js';

// One view per document. Engine changes reuse translated nodes until replacements are ready.
export function createLayout(update) {
  const cardRows = createCardRows();
  const painted = new Map();
  const counts = { local: 0, refined: 0 };
  let style = 'soft',
    display = 'dual';
  // Keep the reader's current paragraph in place when the layout above it changes.
  function preserve(write) {
    if (!window.scrollY || !document.elementsFromPoint) return write();
    let anchor;
    for (const x of [0.48, 0.28, 0.68]) {
      anchor = document
        .elementsFromPoint(innerWidth * x, Math.min(innerHeight * 0.35, 230))
        .find(
          (el) =>
            el.matches(strong + ',a,article') &&
            !el.closest('nav,header,footer,[role=banner]') &&
            !el.matches(marker) &&
            !['fixed', 'sticky'].includes(getComputedStyle(el).position),
        );
      if (anchor) break;
    }
    const y = anchor?.getBoundingClientRect().top;
    write();
    if (anchor?.isConnected) {
      const delta = anchor.getBoundingClientRect().top - y;
      if (Math.abs(delta) > 1) window.scrollBy({ top: delta, behavior: 'instant' });
    }
  }
  function typography(record) {
    const { host, title, block, outside } = record,
      compact = style === 'compact',
      plain = style === 'native';
    const scale = plain ? '1em' : title ? (compact ? '.78em' : '.87em') : compact ? '.88em' : '.96em';
    set(host, {
      'font-size': plain ? scale : 'min(1em,max(13px,' + scale + '))',
      'line-height': block ? (title ? '1.35' : compact ? '1.48' : '1.65') : 'inherit',
      'letter-spacing': plain ? 'inherit' : 'normal',
      'word-spacing': 'normal',
      'margin-block-start': block ? (compact ? '.14em' : title ? '.32em' : '.36em') : '0',
      'font-weight': title && !plain ? '500' : 'inherit',
      opacity: style === 'soft' ? '.76' : '1',
    });
    if (outside) {
      const size = Math.min(title ? 26 : 20, outside.size * (compact ? 0.87 : plain ? 1 : 0.96));
      set(host, {
        'font-size': size + 'px',
        color: outside.color,
        'max-width': outside.width,
        'margin-block-start': outside.gap ? '0' : '.32em',
        opacity: style === 'soft' ? '.86' : '1',
      });
    }
    if (record.restoreText)
      set(host, {
        'font-size': record.textSize,
        'line-height': '1.55',
        'margin-inline-start': '0',
        'margin-block-start': '0',
      });
  }
  function displayText(el, r) {
    r.restoreText?.();
    r.restoreText = null;
    typography(r);
    // Keep links, media, interactive markup and card controls intact.
    if (
      display !== 'zh' ||
      r.outside ||
      !el.matches('p,h1,h2,h3,h4,h5,h6,blockquote,li,figcaption,dd,[data-testid=tweetText]') ||
      el.closest('header,a,button') ||
      el.children.length !== 1 ||
      el.firstElementChild !== r.host
    )
      return;
    const had = el.hasAttribute('style');
    const prev = ['font-size', 'line-height', 'letter-spacing'].map((k) => [
      k,
      el.style.getPropertyValue(k),
      el.style.getPropertyPriority(k),
    ]);
    r.textSize = getComputedStyle(el).fontSize;
    set(el, { 'font-size': '0px', 'line-height': '0px', 'letter-spacing': '0px' });
    r.restoreText = () => {
      for (const [k, v, p] of prev)
        if (el.style.getPropertyValue(k) === '0px') {
          if (v) el.style.setProperty(k, v, p);
          else el.style.removeProperty(k);
        }
      if (!had && !el.getAttribute('style')) el.removeAttribute('style');
    };
    typography(r);
  }
  function switchStyle(next) {
    if (!['native', 'soft', 'compact'].includes(next) || next === style) return;
    style = next;
    preserve(() => painted.forEach(typography));
    cardRows.refresh();
    update({}, true);
  }
  function drop(el) {
    const old = painted.get(el);
    if (!old) return;
    old.restoreText?.();
    cardRows.remove(old);
    old.host.remove();
    painted.delete(el);
    if (old.engine === 'local') counts.local--;
    else counts.refined--;
  }
  function measure(part) {
    const { el } = part,
      css = getComputedStyle(el);
    const layout = css.display;
    if (!part.block || !el.parentElement || el.matches('a,button')) return { layout };
    const clipped =
      parseInt(css.getPropertyValue?.('-webkit-line-clamp')) > 0 ||
      (css.overflowY === 'hidden' && css.maxHeight !== 'none');
    if (!clipped) return { layout };
    const parent = getComputedStyle(el.parentElement);
    if (
      parent.display.includes('grid') ||
      (parent.display.includes('flex') && !parent.flexDirection.startsWith('column'))
    )
      return { layout };
    return {
      layout,
      outside: {
        size: parseFloat(css.fontSize),
        color: css.color,
        width: part.title ? 'min(100%, ' + css.width + ')' : '100%',
        gap: parseFloat(parent.rowGap) > 0,
      },
    };
  }
  function render(job, part, zh, engine, { layout, outside }) {
    const { el, title } = part,
      prev = painted.get(el);
    if (
      prev &&
      prev.text === part.text &&
      engine === 'local' &&
      prev.engine === 'codex' &&
      job.mode === 'codex'
    )
      return;
    if (!zh || norm(zh).toLowerCase() === part.text.toLowerCase()) {
      drop(el);
      return;
    }
    const text = (part.preferred || releaseTitle(part.text) || keepBrand(part.text, zh)).replace(
      /([。！？；，]) +/g,
      '$1',
    );
    if (prev && prev.text === part.text && prev.host.isConnected) {
      prev.model = job.model;
      if (prev.engine !== engine) {
        const n = engine === 'local' ? 1 : -1;
        counts.local += n;
        counts.refined -= n;
        prev.engine = engine;
      }
      if (prev.body.textContent !== text) {
        prev.body.textContent = text;
        if (prev.card) cardRows.invalidate(prev.card.group);
      }
      return;
    }
    drop(el);
    const flex = /flex|grid/.test(layout);
    const block = part.block && (!flex || !!outside);
    const host = document.createElement('span');
    host.dataset.hangjianZh = block ? 'block' : 'inline';
    host.lang = 'zh-Hans';
    host.dir = 'ltr';
    host.translate = false;
    host.className = 'notranslate';
    const record = { host, body: host, text: part.text, block, title, engine, outside, model: job.model };
    set(host, {
      all: 'unset',
      display: block ? 'block' : 'inline',
      'font-family': fonts,
      color: 'inherit',
      'font-weight': title && style !== 'native' ? '500' : 'inherit',
      'text-transform': 'none',
      'text-decoration': 'inherit',
      'white-space': block ? 'normal' : 'inherit',
      'user-select': 'text',
      'overflow-wrap': 'anywhere',
      'word-break': 'normal',
      'max-width': '100%',
      'text-wrap-style': title ? 'balance' : 'pretty',
      'min-width': '0',
      'margin-inline-start': block ? '0' : '.42em',
    });
    typography(record);
    if (outside && text.length > 100 && !title && !el.closest('a,button,[role=button]')) {
      const body = (record.body = document.createElement('span'));
      const button = document.createElement('button');
      button.type = 'button';
      set(button, {
        all: 'unset',
        cursor: 'pointer',
        display: 'inline-block',
        'font-size': '.88em',
        'font-family': fonts,
        'text-decoration': 'underline',
        'text-underline-offset': '.2em',
        padding: '.25em .3em .25em 0',
        'font-weight': '500',
      });
      let open = false;
      const expand = () => {
        set(body, {
          all: 'unset',
          display: open ? 'block' : '-webkit-box',
          '-webkit-box-orient': 'vertical',
          '-webkit-line-clamp': open ? 'none' : '3',
          overflow: open ? 'visible' : 'hidden',
        });
        button.textContent = open ? '收起译文' : '展开译文';
        button.setAttribute('aria-expanded', String(open));
      };
      button.addEventListener('click', (e) => {
        e.stopPropagation();
        open = !open;
        preserve(expand);
      });
      button.addEventListener('focus', () => set(button, { outline: '1px solid currentColor' }));
      button.addEventListener('blur', () => set(button, { outline: 'none' }));
      expand();
      host.append(body, button);
    }
    record.body.textContent = text;
    const last = el.lastElementChild;
    const icon =
      last &&
      el.matches('a,button') &&
      !last.textContent.trim() &&
      (last.matches('svg,img') || last.querySelector('svg,img'));
    if (outside) el.after(host);
    else if (icon) last.before(host);
    else el.append(host);
    cardRows.track(el, record);
    if (display === 'zh') displayText(el, record);
    painted.set(el, record);
    if (engine === 'local') counts.local++;
    else counts.refined++;
  }
  function flush(job) {
    if (job.controller.signal.aborted || !job.writes.size) return;
    const ready = [];
    for (const row of job.writes.values()) {
      const { el, text } = row.part;
      if (el.isConnected && !el.closest(skip) && original(el) === text)
        ready.push({ ...row, layout: measure(row.part) });
    }
    job.writes.clear();
    if (ready.length)
      preserve(() => {
        for (const r of ready) render(job, r.part, r.zh, r.engine, r.layout);
        cardRows.layout();
      });
    update();
  }
  function enqueue(job, part, zh, engine) {
    if (job.controller.signal.aborted) return;
    if (engine === 'local' && job.writes.get(part.el)?.engine === 'codex') return;
    job.writes.set(part.el, { part, zh, engine });
    if (!job.nextFrame) {
      job.nextFrame = true;
      frame(() => {
        job.nextFrame = false;
        flush(job);
      });
    }
  }

  function setDisplay(next) {
    if (display === next) return;
    display = next;
    preserve(() => painted.forEach((record, el) => displayText(el, record)));
    cardRows.refresh();
  }
  function reset() {
    preserve(() => {
      for (const el of painted.keys()) drop(el);
    });
  }
  return {
    painted,
    counts,
    drop,
    flush,
    enqueue,
    reset,
    switchStyle,
    setDisplay,
    get style() {
      return style;
    },
    get display() {
      return display;
    },
  };
}
