import { at } from './batch.js';
import { transcriptSearch } from './search.js';
import { createRepeat } from './repeat.js';
const pad = (n, width = 2) => String(n).padStart(width, '0');
function clock(seconds, precise = false) {
  const ms = Math.max(0, Math.round(seconds * 1000));
  const h = Math.floor(ms / 3600000);
  return (
    (h || precise ? pad(h) + ':' : '') +
    pad(Math.floor(ms / 60000) % 60) +
    ':' +
    pad(Math.floor(ms / 1000) % 60) +
    (precise ? ',' + pad(ms % 1000, 3) : '')
  );
}

export function srt(rows, translation) {
  return (
    rows
      .map(({ at: start, end, text }, i) => {
        const zh = translation(text);
        const until = Math.min(end, rows[i + 1]?.at ?? Infinity);
        return [
          i + 1,
          clock(start, true) + ' --> ' + clock(Math.max(start + 0.001, until), true),
          ...new Set([zh, text].filter(Boolean).map((s) => s.replace(/[\r\n]+/g, ' ').trim())),
        ].join('\n');
      })
      .join('\n\n') + '\n'
  );
}

// When the site supplies no timeline, keep only observed lines, never inferred future text.
export function recordCue(s, text) {
  if (s.rows.length) return;
  const time = s.v.currentTime,
    rows = s.captured;
  if (!Number.isFinite(time)) return;
  const index = at(rows, time),
    previous = rows[index];
  // Dictation revises a phrase as the speaker finishes it. Keep its start
  // time and replace the hypothesis instead of exporting a staircase of fragments.
  if (
    s.speech &&
    text &&
    previous &&
    time >= previous.at &&
    time < previous.end &&
    time - previous.at < 8 &&
    text.length > previous.text.length &&
    text.toLocaleLowerCase().startsWith(previous.text.toLocaleLowerCase()) &&
    (/^[\s,.!?，。！？]/u.test(text.slice(previous.text.length)) || s.speech === 'ja-JP')
  ) {
    previous.text = text;
    previous.end = Math.min(time + 4, rows[index + 1]?.at ?? Infinity);
    s.cueRevision = (s.cueRevision || 0) + 1;
    return;
  }
  if (previous && time > previous.at && time < previous.end) previous.end = time;
  if (!text) return;
  const row = { at: time, end: time + 4, text };
  if (previous && time === previous.at) rows[index] = row;
  else rows.splice(index + 1, 0, row);
  if (rows.length > 1800) rows.shift();
  s.cueRevision = (s.cueRevision || 0) + 1;
}

const css = `
:host{color-scheme:light dark}
*{box-sizing:border-box}
aside{--paper:light-dark(#fcfcf9,#19221f);--ink:light-dark(#192e27,#eff7f3);--soft:light-dark(#597067,#b2c6be);--tint:light-dark(#e1f1e8,#244339);--line:light-dark(#dfe8e2,#374741);--jade:light-dark(#11624e,#96dfc5);
 display:flex;flex-direction:column;width:min(356px,calc(100vw - 24px));height:min(615px,calc(100dvh - 40px));border-radius:18px;border:1px solid var(--line);color:var(--ink);background:var(--paper);box-shadow:0 15px 55px #081e2433;font:14px/1.55 system-ui,"PingFang SC",sans-serif;overflow:hidden}
header,footer{display:flex;align-items:center;gap:8px;padding:12px 14px}
strong{font-size:16px;margin-right:auto}
button,input{font:inherit;color:inherit;background:none;border:none}
button{cursor:pointer;border-radius:9px;padding:6px 9px}
button:hover,button[aria-current=true],button[aria-pressed=true]{background:var(--tint)}
button:focus-visible,input:focus-visible{outline:2px solid var(--jade);outline-offset:-2px}
header button,footer button,time{font-size:12px;color:var(--jade);font-weight:550}
input{margin:0 14px 10px;border-radius:10px;border:1px solid var(--line);padding:8px 10px;min-height:36px}
section{flex:1;overflow:auto;overscroll-behavior:contain;padding:0 9px;scrollbar-width:thin}
section button{display:grid;width:100%;grid-template-columns:auto 1fr;column-gap:10px;text-align:left;overflow-wrap:anywhere;margin:2px 0;padding:10px}
time{font-variant-numeric:tabular-nums;padding-top:2px}
span{grid-column:2}span+span:not(:empty){font-size:13px;color:var(--soft);margin-top:3px}
footer{border-top:1px solid var(--line);color:var(--soft);font-size:12px}
footer button{white-space:nowrap;flex-shrink:0}footer div{margin-right:auto}button:disabled{opacity:.55;cursor:default}
@media(max-width:350px){footer{gap:2px;padding:8px 6px}footer button{padding:6px}}
p{text-align:center;color:var(--soft);padding:18px}
`;
export function openTranscript(s, live) {
  const host = document.createElement('div');
  host.dataset.hjVideo = 'transcript';
  host.translate = false;
  host.style.cssText =
    'all:initial!important;position:fixed!important;right:12px!important;top:20px!important;z-index:2147483647!important;display:block!important';
  const root = host.attachShadow({ mode: 'closed' });
  const add = (parent, tag, text = '') => {
    const el = document.createElement(tag);
    el.textContent = text;
    parent.append(el);
    return el;
  };
  add(root, 'style', css);
  const panel = add(root, 'aside'),
    header = add(panel, 'header');
  add(header, 'strong', '字幕文稿');
  const follow = add(header, 'button', '定位当前'),
    close = add(header, 'button', '关闭');
  const query = add(panel, 'input');
  query.type = 'search';
  query.placeholder = '搜索原文或译文';
  query.setAttribute('aria-label', query.placeholder);
  const list = add(panel, 'section'),
    footer = add(panel, 'footer'),
    hint = add(footer, 'div'),
    repeat = createRepeat(s, add(footer, 'button'), live),
    download = add(footer, 'button', '下载 SRT');
  download.title = '导出原文及已有译文';
  let following = true,
    start = -1,
    lastIndex,
    source,
    count,
    lastTerm,
    cueRevision,
    previous,
    lastRevision;
  const rows = () => (s.rows.length ? s.rows : s.captured);
  const translation = (t) => s.refined.get(t) || s.fast.get(t) || '';
  const search = transcriptSearch(translation);
  const edits = new Set();
  function change(text) {
    search.change(text);
    edits.add(text);
  }
  let term = '',
    filtered = [],
    buttons = new Map();
  const pageSize = 80;
  function update(force = false) {
    if (!live(s)) return;
    const items = rows();
    const current = at(items, s.v.currentTime);
    const index = items[current]?.end > s.v.currentTime ? current : -1;
    const contentChanged =
      source !== items || count !== items.length || lastTerm !== term || cueRevision !== s.cueRevision;
    const translated = lastRevision !== s.revision;
    const changed = contentChanged || translated;
    repeat.refresh(index);
    if (!force && !changed && lastIndex === index) return;
    cueRevision = s.cueRevision;
    source = items;
    count = items.length;
    lastTerm = term;
    lastRevision = s.revision;
    const before = filtered;
    filtered = contentChanged || force ? search.reset(items, term) : search.results();
    const size = term ? filtered.length : count;
    if (following && !term && (start < 0 || index < start || index >= start + pageSize))
      start = Math.max(0, index - 15);
    start = Math.max(0, Math.min(start, Math.max(0, size - 1)));
    if (
      force ||
      contentChanged ||
      before !== filtered ||
      (!buttons.has(index) && following && index >= 0 && !term)
    ) {
      const fragment = document.createDocumentFragment();
      buttons = new Map();
      function more(label, offset) {
        const b = add(fragment, 'button', label);
        b.onclick = () => {
          following = false;
          start = Math.max(0, start + offset);
          update(true);
          list.scrollTop = 0;
        };
      }
      if (start > 0) more('↑ 上一组', -pageSize);
      for (let j = start; j < Math.min(start + pageSize, size); j++) {
        const i = term ? filtered[j] : j,
          row = items[i];
        const button = add(fragment, 'button');
        buttons.set(i, button);
        add(button, 'time', clock(row.at));
        const zh = translation(row.text);
        add(button, 'span', zh || row.text);
        add(button, 'span', zh && zh !== row.text ? row.text : '');
        button.onclick = (e) => {
          if (e.isTrusted && live(s)) {
            repeat.stop();
            s.v.currentTime = row.at;
            following = !term;
            update();
          }
        };
      }
      if (start + pageSize < size) more('↓ 下一组', pageSize);
      if (!size) add(fragment, 'p', term ? '没有匹配的字幕' : '播放视频并打开字幕后，文稿会出现在这里。');
      list.replaceChildren(fragment);
      hint.textContent = term
        ? size + ' 条匹配'
        : (s.rows.length ? '时间轴 · ' : '已显示 · ') + size + ' 条';
      download.disabled = !count;
    }
    if (translated && before === filtered && !force) {
      for (const [i, b] of buttons) {
        const t = items[i].text;
        if (!edits.has(t)) continue;
        const zh = translation(t);
        if (b.children[1].textContent === (zh || t)) continue;
        b.children[1].textContent = zh || t;
        b.children[2].textContent = t === zh ? '' : t;
      }
    }
    edits.clear();
    if (previous !== buttons.get(index)) {
      previous?.removeAttribute('aria-current');
      previous = buttons.get(index);
      previous?.setAttribute('aria-current', 'true');
    }
    if (following && previous && (force || index !== lastIndex))
      previous.scrollIntoView({ block: 'nearest' });
    lastIndex = index;
  }
  const applyQuery = () => {
    const next = query.value.trim().toLowerCase();
    if (term === next) return;
    term = next;
    following = false;
    start = 0;
    update(true);
    list.scrollTop = 0;
  };
  query.oninput = (e) => {
    if (!e.isComposing) applyQuery();
  };
  query.addEventListener('compositionend', applyQuery);
  list.onwheel = list.ontouchstart = () => {
    following = false;
  };
  follow.onclick = () => {
    following = true;
    start = -1;
    term = '';
    query.value = '';
    update(true);
  };
  function dispose() {
    repeat.dispose();
    host.remove();
  }
  close.onclick = () => {
    dispose();
    s.transcript = null;
    s.view.place();
  };
  panel.onkeydown = (e) => {
    e.stopPropagation();
    if (e.key === 'Escape' && !e.isComposing) {
      if (query.value) follow.click();
      else close.click();
    }
  };
  download.onclick = (e) => {
    if (!e.isTrusted || !live(s) || !rows().length) return;
    const a = document.createElement('a');
    a.download = 'Hangjian.srt';
    a.href = URL.createObjectURL(
      new Blob(['\uFEFF', srt(rows(), translation)], { type: 'application/x-subrip;charset=utf-8' }),
    );
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 30000);
  };
  document.body.append(host);
  update(true);
  function fit(rect) {
    const parent = document.fullscreenElement?.contains(s.v) ? document.fullscreenElement : document.body;
    if (host.parentNode !== parent) parent.append(host);
    const right = innerWidth - 12;
    const inset = Math.max(0, rect.right - (right - panel.offsetWidth - 8));
    const compact = rect.width - inset < 300;
    // On narrow players the transcript occupies the upper part of the picture.
    panel.style.maxHeight = compact
      ? Math.max(150, Math.min(innerHeight * 0.45, rect.bottom - 195)) + 'px'
      : '';
    return compact ? 0 : inset;
  }
  return { update, fit, dispose, change, seeking: repeat.seeking, stopRepeat: repeat.stop };
}
