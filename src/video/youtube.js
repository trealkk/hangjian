import { clean, cc, container } from './player.js';
export function createYouTube(live) {
  function onScreen(v) {
    const root = container(v);
    if (!root) return [];
    const lines = [...root.querySelectorAll('.ytp-caption-window-container .caption-visual-line')]
      .map((line) => clean(line.textContent))
      .filter(Boolean);
    if (lines.length) return lines;
    return [
      clean([...root.querySelectorAll('.ytp-caption-segment')].map((seg) => seg.textContent).join(' ')),
    ].filter(Boolean);
  }
  const plain = (t) => t.toLowerCase().replace(/[^\p{Letter}\p{Number}]/gu, '');
  // Rolling CC shows the previous line plus a growing prefix of the new one.
  // Resolve that prefix to the *same full text* used by the lookahead cache.
  function currentRow(s, lines, index) {
    const row = s.rows[index],
      time = s.v.currentTime;
    if (!row || time >= row.end || !lines.length) return '';
    const last = plain(lines.at(-1)),
      key = row.key;
    if (!key || !last) return '';
    if (
      last === key ||
      lines.join(' ').includes(row.text) ||
      (last.length >= 3 && key.startsWith(last)) ||
      (s.matched === row && key.includes(last)) ||
      (index > 0 && s.matched === s.rows[index - 1] && key.startsWith(last))
    ) {
      s.matched = row;
      return row.text;
    }
    return '';
  }
  function resetRoll(s) {
    clearTimeout(s.roll?.timer);
    s.roll = null;
  }
  function resolve(s, lines, index, commit) {
    const text = clean(lines.join(' '));
    if (!text) {
      resetRoll(s);
      return '';
    }
    const row = currentRow(s, lines, index);
    if (row) {
      resetRoll(s);
      return row;
    }
    if (
      !container(s.v)?.querySelector('.ytp-caption-window-rollup') ||
      (!/[\u3040-\u30ff]/.test(text) && /\p{Script=Han}{2}/u.test(text))
    ) {
      resetRoll(s);
      return text;
    }
    // No reliable timeline: take a completed line at rollover, and flush the
    // growing line on a speech pause. Do not send each word to either engine.
    const last = lines.at(-1),
      previous = lines.at(-2) || '';
    const roll = (s.roll ??= { value: s.current, last: '', previous: '', since: Date.now() });
    if (s.v.paused) {
      clearTimeout(roll.timer);
      roll.value = last;
      return last;
    }
    if (roll.last === last && roll.previous === previous) return roll.value;
    clearTimeout(roll.timer);
    if (previous !== roll.previous) {
      if (previous) roll.value = previous;
      roll.since = Date.now();
    }
    roll.previous = previous;
    roll.last = last;
    const flush = () => {
      if (
        !live(s) ||
        s.roll !== roll ||
        s.ad ||
        s.v.seeking ||
        cc(s.v)?.getAttribute('aria-pressed') === 'false'
      )
        return;
      roll.value = last;
      roll.since = Date.now();
      commit(last);
    };
    roll.timer = setTimeout(flush, Math.min(620, Math.max(0, 1600 - (Date.now() - roll.since))));
    return roll.value;
  }
  function parse(data) {
    if (!Array.isArray(data?.events)) return [];
    return data.events
      .filter((e) => Number.isFinite(e.tStartMs) && Array.isArray(e.segs))
      .map((e) => ({
        at: e.tStartMs / 1000,
        end: (e.tStartMs + Math.min(30000, e.dDurationMs || 4000)) / 1000,
        text: clean(e.segs.map((s) => s.utf8 || '').join('')),
      }))
      .filter((e) => e.text && e.at >= 0)
      .sort((a, b) => a.at - b.at)
      .map((row) => ({ ...row, key: plain(row.text) }));
  }
  // Only replay an already requested caption resource from the current YouTube video.
  // No cookies, URLs, timestamps or player state go to the translation engine.
  async function timeline(s) {
    if (
      !live(s) ||
      s.loading ||
      s.ad ||
      !performance.getEntriesByType ||
      cc(s.v)?.getAttribute('aria-pressed') !== 'true'
    )
      return;
    const seen = performance.getEntriesByType('resource');
    for (let i = seen.length - 1; i >= 0; i--) {
      if (!seen[i].name.includes('/api/timedtext?')) continue;
      const u = new URL(seen[i].name);
      if (
        u.origin !== location.origin ||
        u.pathname !== '/api/timedtext' ||
        u.searchParams.get('v') !== s.key ||
        u.searchParams.get('fmt') !== 'json3'
      )
        continue;
      if (!/^(en|ja)(-|$)/.test(u.searchParams.get('tlang') || u.searchParams.get('lang') || '')) {
        s.rows = [];
        s.matched = null;
        s.resource = null;
        return;
      }
      if (s.resource === u.href) return;
      s.resource = u.href;
      s.loading = true;
      s.rows = [];
      s.matched = null;
      try {
        const r = await fetch(u.href, {
          cache: 'force-cache',
          mode: 'same-origin',
          credentials: 'same-origin',
          redirect: 'error',
          signal: s.ctrl.signal,
        });
        if (!r.ok || Number(r.headers.get('content-length')) > 4e6) return;
        const raw = await r.text();
        if (live(s) && raw.length < 4e6 && s.resource === u.href) s.rows = parse(JSON.parse(raw));
      } catch {
      } finally {
        s.loading = false;
      }
      return;
    }
  }
  // Open YouTube's own chooser only on request. The viewer chooses the track.
  function showTracks(s) {
    if (!live(s)) return;
    const root = container(s.v),
      button = root?.querySelector(
        '.ytp-settings-button,button[aria-label="设置"],button[aria-label="Settings"]',
      );
    const hint = () => s.view.notice('请点播放器右下角的设置 → 字幕，选择英语或日语');
    if (!button) {
      hint();
      return;
    }
    if (button.getAttribute('aria-expanded') !== 'true') button.click();
    let attempt = 0;
    const open = () => {
      if (!live(s)) return;
      const labels = root.querySelectorAll(
        '.ytp-settings-menu .ytp-menuitem-label,.ytp-panel-menu .ytp-menuitem-label',
      );
      const label = [...labels].find((el) =>
        /^(?:字幕|Subtitles|Closed captions|Captions|자막)(?:$|\s|\/|（|\()/i.test(el.textContent.trim()),
      );
      if (label) {
        label.closest('.ytp-menuitem')?.click();
        return;
      }
      if (++attempt < 6) setTimeout(open, 75);
      else hint();
    };
    setTimeout(open, 100);
  }
  return { onScreen, timeline, showTracks, resolve, resetRoll };
}
