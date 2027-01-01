import { caption } from '../shared/caption.js';
import { language } from './batch.js';
import { xSite, xCaptionNode } from './x.js';
import { container, yt } from './player.js';
export function renderLayer(s, { live, showTracks, settings }) {
  const host = document.createElement('div');
  host.dataset.hjVideo = '';
  host.translate = false;
  host.style.cssText =
    'all:initial!important;display:block!important;position:fixed!important;pointer-events:none!important;z-index:2147483646!important;overflow:hidden!important';
  const root = host.attachShadow({ mode: 'closed' }),
    stage = document.createElement('div'),
    note = document.createElement('div');
  stage.style.cssText =
    'position:absolute;inset-inline:0;display:flex;justify-content:center;pointer-events:none';
  note.style.cssText =
    'display:none;position:absolute;top:10%;left:50%;transform:translateX(-50%);background:#102b27ed;border:1px solid #ffffff38;color:#fff;padding:9px 15px;border-radius:12px;font:13px/1.55 system-ui,sans-serif;max-width:85%;width:max-content;text-align:center';
  root.append(stage, note);
  const draw = caption(stage);
  let width = 0,
    prior = null,
    styleTag,
    timer;
  let displayed = '',
    translation = '',
    holdTimer = null,
    managed = false;
  function reveal() {
    if (prior) {
      if (prior.el.style.getPropertyValue('opacity') === '0') {
        if (prior.value) prior.el.style.setProperty('opacity', prior.value, prior.priority);
        else prior.el.style.removeProperty('opacity');
      }
      prior = null;
    }
    styleTag?.remove();
    styleTag = null;
    s.v.removeAttribute('data-hj-cues');
  }
  function hideNative() {
    const el = xSite ? xCaptionNode(s.v) : container(s.v)?.querySelector('.ytp-caption-window-container');
    if (el) {
      if (el !== prior?.el) {
        reveal();
        prior = {
          el,
          value: el.style.getPropertyValue('opacity'),
          priority: el.style.getPropertyPriority('opacity'),
        };
      }
      if (el.style.getPropertyValue('opacity') !== '0') el.style.setProperty('opacity', '0', 'important');
    }
    if (s.track && !yt && !styleTag) {
      s.v.setAttribute('data-hj-cues', '');
      styleTag = document.createElement('style');
      styleTag.textContent =
        'video[data-hj-cues]::cue { color:transparent!important;background:transparent!important;text-shadow:none!important }';
      document.head.append(styleTag);
    }
  }
  function show(text, zh, force = false) {
    if (!force && displayed === text && translation === zh) return;
    displayed = text;
    translation = zh;
    const config = settings();
    if (xSite && text && !zh) draw(config, text, '', width);
    else draw(s.mode ? { ...config, videoMode: s.mode } : config, zh, text, width);
  }
  function clear() {
    clearTimeout(holdTimer);
    holdTimer = null;
    if (managed) {
      managed = false;
      reveal();
    }
    show('', '');
  }
  function paint(force = false) {
    const text = s.current;
    let zh = s.refined.get(text) || s.fast.get(text) || '';
    // Do not change the wording underneath the reader. A late refinement
    // remains available on pause, in history and when replaying the cue.
    if (text && text === displayed && translation && !s.v.paused) zh = translation;
    if (zh) {
      clearTimeout(holdTimer);
      holdTimer = null;
      managed = true;
      hideNative();
      show(text, zh, force);
      return;
    }
    if (xSite && text && !translation && !s.speech) {
      // Never leave the raw, timestamped X cue visible while a model loads.
      managed = true;
      hideNative();
      show(text, '', force);
      return;
    }
    if (!managed) return;
    if (text && !language(text)) {
      clear();
      return;
    }
    if (force) show(displayed, translation, true);
    // Hold both lines as one pair. A gap may be a transient DOM removal.
    // A slow or failed engine must still give the original back promptly.
    // When an empty frame is immediately followed by new text, allow that
    // translation its full latency budget, independent of the gap timer.
    if (holdTimer !== null && (!text || paint.awaiting)) return;
    clearTimeout(holdTimer);
    paint.awaiting = !!text;
    holdTimer = setTimeout(
      () => {
        holdTimer = null;
        if (!live(s)) return;
        if (!s.current) show('', '');
        else if (s.fast.has(s.current) || s.refined.has(s.current)) paint();
        else if (xSite) {
          hideNative();
          show(s.current, '');
        } else clear();
      },
      text ? 520 : 220,
    );
  }
  function place() {
    if (!live(s)) return;
    const config = settings();
    const full = document.fullscreenElement;
    const parent = full && full.contains(s.v) ? full : document.body;
    if (parent !== host.parentElement) parent.append(host);
    const rect = s.v.getBoundingClientRect();
    width = rect.width - (s.transcript?.fit(rect) || 0);
    const left = rect.left,
      top = rect.top;
    for (const [key, n] of Object.entries({ left, top, width, height: rect.height }))
      host.style.setProperty(key, n + 'px', 'important');
    stage.style.bottom =
      Math.min(rect.height * 0.4, Math.max(xSite ? 46 : 28, (rect.height * config.offset) / 100)) + 'px';
    // A scroll only repositions the layer. Avoid rewriting two lines on every frame.
    if (place.width !== width || place.style !== config) {
      paint(true);
      place.width = width;
      place.style = config;
    }
  }
  const opts = { passive: true, signal: s.ctrl.signal };
  let raf;
  function schedule() {
    if (!raf)
      raf = requestAnimationFrame(() => {
        raf = 0;
        place();
      });
  }
  addEventListener('scroll', schedule, { ...opts, capture: true });
  addEventListener('resize', schedule, opts);
  document.addEventListener('fullscreenchange', schedule, opts);
  const ro = new ResizeObserver(schedule);
  ro.observe(s.v);
  place();
  return {
    paint,
    place,
    clear,
    maintain() {
      if (managed) hideNative();
    },
    offer(message, choose) {
      clearTimeout(timer);
      note.textContent = message;
      note.style.display = 'block';
      const actions = document.createElement('div');
      actions.style.cssText = 'display:flex;gap:6px;justify-content:center;margin-top:6px';
      const choices = choose
        ? [
            ['英语听译', 'en-US'],
            ['日语听译', 'ja-JP'],
            ['关闭', ''],
          ]
        : [['关闭', '']];
      for (const [label, lang] of choices) {
        const action = document.createElement('button');
        action.textContent = label;
        action.type = 'button';
        action.style.cssText =
          'cursor:pointer;pointer-events:auto;font:inherit;border:1px solid #ffffff66;border-radius:7px;background:#ffffff16;color:white;padding:3px 8px';
        action.onclick = (e) => {
          if (!e.isTrusted || !live(s)) return;
          e.stopPropagation();
          e.preventDefault();
          this.dismiss();
          if (lang) choose(lang);
        };
        actions.append(action);
      }
      note.append(actions);
    },
    notice(msg, choose = false) {
      clearTimeout(timer);
      note.textContent = msg;
      note.style.display = 'block';
      if (choose) {
        const action = document.createElement('button');
        action.textContent = '选择原文字幕';
        action.style.cssText =
          'cursor:pointer;pointer-events:auto;font:inherit;border:1px solid #ffffff66;border-radius:7px;background:#ffffff16;color:white;margin-left:10px;padding:3px 8px';
        action.onclick = (e) => {
          if (!e.isTrusted) return;
          e.stopPropagation();
          e.preventDefault();
          note.style.display = 'none';
          // Let the player finish its outside-click handling before opening its controls.
          setTimeout(() => {
            if (live(s)) showTracks(s);
          }, 50);
        };
        note.append(action);
      }
      timer = setTimeout(() => (note.style.display = 'none'), choose ? 9500 : 3500);
    },
    dismiss() {
      clearTimeout(timer);
      note.style.display = 'none';
    },
    dispose() {
      if (raf) cancelAnimationFrame(raf);
      clearTimeout(timer);
      clearTimeout(holdTimer);
      ro.disconnect();
      reveal();
      host.remove();
    },
  };
}
