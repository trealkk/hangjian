import { at } from './batch.js';

// Repeat only explicit, seekable timeline cues. Never synthesize a loop from
// the estimated duration of a live caption, or resume a user's paused video.
export function createRepeat(s, button, live) {
  const video = s.v,
    ctrl = new AbortController();
  const opts = { signal: ctrl.signal };
  let loop,
    timer,
    replay = false;
  function eligible(index) {
    const row = s.rows[index];
    if (!row || s.ad || video.ended) return;
    const end = Math.min(row.end, s.rows[index + 1]?.at ?? Infinity);
    if (!Number.isFinite(end) || end - row.at < 0.35 || video.currentTime >= end) return;
    const ranges = video.seekable;
    for (let i = 0; i < ranges.length; i++) {
      if (row.at >= ranges.start(i) && end <= ranges.end(i) + 0.05) return { row, end, index };
    }
  }
  function refresh(index = at(s.rows, video.currentTime)) {
    if (loop && (s.rows[loop.index] !== loop.row || s.ad)) stop();
    const disabled = !loop && !eligible(index);
    if (button.disabled === disabled && button.title) return;
    button.disabled = disabled;
    button.title = button.disabled
      ? '需要带时间轴、可跳转的当前字幕'
      : '重复播放当前一句，跳转到其他句子会退出';
  }
  function stop() {
    clearTimeout(timer);
    loop = null;
    replay = false;
    button.setAttribute('aria-pressed', 'false');
    button.textContent = '单句循环';
  }
  function schedule() {
    clearTimeout(timer);
    if (!loop) return;
    if (!live(s) || s.ad || s.rows[loop.index] !== loop.row || video.ended) return stop();
    if (video.seeking || video.paused || video.playbackRate <= 0) return;
    const remaining = (loop.end - video.currentTime) / video.playbackRate;
    if (remaining <= 0.025) {
      replay = true;
      try {
        video.currentTime = loop.row.at;
      } catch {
        stop();
      }
      return;
    }
    timer = setTimeout(schedule, Math.max(16, Math.min(5000, remaining * 1000 - 15)));
  }
  function seeking() {
    if (!loop) return false;
    if (replay && Math.abs(video.currentTime - loop.row.at) < 0.15) return true;
    stop();
    return false;
  }
  function dispose() {
    stop();
    ctrl.abort();
  }
  for (const event of ['play', 'pause', 'ratechange', 'timeupdate'])
    video.addEventListener(event, schedule, opts);
  video.addEventListener(
    'seeked',
    () => {
      replay = false;
      schedule();
    },
    opts,
  );
  button.onclick = (e) => {
    if (!e.isTrusted || !live(s)) return;
    if (loop) return stop();
    loop = eligible(at(s.rows, video.currentTime));
    if (!loop) return;
    button.textContent = '退出循环';
    button.setAttribute('aria-pressed', 'true');
    schedule();
  };
  stop();
  refresh();
  return { refresh, stop, seeking, dispose };
}
