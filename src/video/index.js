import { provider } from '../shared/models.js';
import { openTranscript, recordCue } from './transcript.js';
import { glossary } from '../shared/glossary.js';
import * as preferences from '../shared/settings.js';
import { yt, clean, videoKey, tracks, player, container, cc, cueText } from './player.js';
import { createYouTube } from './youtube.js';
import { at, language } from './batch.js';
import { createScheduler } from './subtitles.js';
import { renderLayer } from './overlay.js';
import { createButton } from './button.js';

function mountVideo() {
  let protect = glossary(),
    config = preferences.base,
    pinned = false,
    session = null,
    status = '',
    lastAuto,
    active = true,
    timer;
  const lifetime = new AbortController();
  const live = (s) => s === session && !s.ctrl.signal.aborted && s.v.isConnected && videoKey(s.v) === s.key;

  const { onScreen, timeline, showTracks, resolve: resolveYouTube, resetRoll } = createYouTube(live);
  const { quick, prepareNext, refine, warn } = createScheduler(live);
  const toggle = () => (session ? stop() : start(player(), true));
  const button = createButton({ getSession: () => session, getConfig: () => config, toggle });
  const { decorate, mount } = button;
  function change(s, text) {
    if (!live(s) || text === s.current) return;
    clearTimeout(s.delay);
    s.current = text;
    if (!text || language(text)) recordCue(s, text);
    s.transcript?.update();
    s.view.paint();
    if (yt && text && !language(text) && /\p{Script=Han}{2}/u.test(text)) {
      if (!s.chinese) {
        s.chinese = true;
        s.rows = [];
        s.captured = [];
        s.transcript?.update(true);
        s.resource = null;
        s.batch?.abort();
        s.recent = [];
        s.view.notice('当前为中文字幕，请选英语或日语', true);
      }
      return;
    }
    if (!text || !language(text)) return;
    s.found = true;
    if (s.chinese) {
      s.chinese = false;
      s.view.dismiss();
      s.lastTry = 0;
    }
    s.delay = setTimeout(
      async () => {
        if (!live(s) || s.current !== text) return;
        s.delay = null;
        s.recent.push(text);
        if (s.recent.length > 36) s.recent.shift();
        quick(s, text);
        if (yt && s.engine !== 'chrome' && !s.rows.length && !s.batches) {
          // Let YouTube finish exposing its first set of timed cues without delaying Chrome.
          s.preparing = true;
          try {
            await Promise.race([timeline(s), new Promise((r) => setTimeout(r, 450))]);
          } finally {
            s.preparing = false;
          }
        }
        if (live(s) && s.current === text) {
          prepareNext(s);
          refine(s);
        }
      },
      yt && s.matched?.text !== text ? 30 : 0,
    );
  }
  function clearCue(s) {
    clearTimeout(s.delay);
    s.delay = null;
    s.next = null;
    s.matched = null;
    resetRoll(s);
    s.current = '';
    s.view.clear();
  }
  function stop(message = '') {
    const s = session;
    session = null;
    status = message;
    if (!s) return;
    if (!yt) clearInterval(timer);
    s.batch?.abort();
    s.quickTask?.abort();
    s.ctrl.abort();
    clearTimeout(s.delay);
    clearTimeout(s.emptyTimer);
    resetRoll(s);
    s.observer?.disconnect();
    s.transcript?.dispose();
    s.view.dispose();
    for (const tr of s.models.values()) tr.destroy();
    if (s.restoreTrack && s.track?.mode === 'showing') s.track.mode = s.restoreTrack;
    const b = cc(s.v);
    if (s.enabledCC && b?.getAttribute('aria-pressed') === 'true' && s.key === videoKey(s.v)) b.click();
    decorate();
  }
  function attach(s) {
    if (yt) {
      const r = container(s.v),
        button = cc(s.v);
      if (!r) return;
      if (
        !s.ccTried &&
        button &&
        button.getAttribute('aria-disabled') !== 'true' &&
        button.getAttribute('aria-pressed') === 'false'
      ) {
        s.ccTried = true;
        s.enabledCC = true;
        button.click();
      }
      if (button?.getAttribute('aria-pressed') === 'true') s.ccTried = true;
      const node = r.querySelector('.ytp-caption-window-container');
      if (node && s.observed !== node) {
        s.observer?.disconnect();
        s.observed = node;
        s.observer = new MutationObserver(() => sync(s));
        s.observer.observe(node, { subtree: true, childList: true, characterData: true });
        s.view.maintain();
      }
      if (!s.chinese && Date.now() - s.lastTry > 4000) {
        s.lastTry = Date.now();
        const before = s.rows;
        timeline(s).then(() => {
          if (live(s) && s.rows !== before && s.rows.length) sync(s);
        });
      }
    } else {
      const all = tracks(s.v);
      const other = [...s.v.textTracks].some(
        (track) =>
          track.mode === 'showing' &&
          ['captions', 'subtitles'].includes(track.kind) &&
          !all.includes(track),
      );
      if (other) return stop('请先在播放器里选择英文或日文字幕');
      const t =
        all.find((a) => a.mode === 'showing') || all.find((a) => /^(en|ja)/i.test(a.language)) || all[0];
      if (!t) {
        if (s.track) stop('字幕轨道已移除');
        return;
      }
      if (s.track === t) return;
      if (s.track) {
        s.track.removeEventListener('cuechange', s.cueListener);
        s.seq++;
        s.batch?.abort();
        s.quickTask?.abort();
        s.recent = [];
        s.captured = [];
        s.found = false;
        clearCue(s);
      }
      if (s.track && s.restoreTrack && s.track.mode === 'showing') s.track.mode = s.restoreTrack;
      s.track = t;
      s.restoreTrack = t.mode;
      if (t.mode !== 'showing') t.mode = 'showing';
      s.cueListener = () => sync(s);
      t.addEventListener('cuechange', s.cueListener, { signal: s.ctrl.signal });
      s.rows = [];
      s.rowCount = 0;
    }
  }
  function sync(s) {
    if (!live(s)) return;
    const v = s.v;
    s.ad = !!container(v)?.matches('.ad-showing,.ad-interrupting');
    if (s.ad || v.seeking || v.ended || Date.now() < s.quietUntil) {
      if (s.ad) {
        s.transcript?.stopRepeat();
        s.batch?.abort();
        s.quickTask?.abort();
      }
      clearCue(s);
      return;
    }
    if ((yt && cc(v)?.getAttribute('aria-pressed') === 'false') || s.track?.mode === 'disabled') {
      s.transcript?.stopRepeat();
      s.batch?.abort();
      clearCue(s);
      return;
    }
    const cues = s.track?.cues;
    if (
      cues &&
      (cues.length !== s.rowCount || cues[0] !== s.firstRow || cues[cues.length - 1] !== s.lastRow)
    ) {
      s.firstRow = cues[0];
      s.lastRow = cues[cues.length - 1];
      s.rowCount = s.track.cues.length;
      s.rows = Array.from(s.track.cues, (c) => ({
        at: c.startTime,
        end: c.endTime,
        text: clean(c.text),
      })).filter((c) => c.text);
    }
    const t = yt
      ? resolveYouTube(s, onScreen(v), at(s.rows, v.currentTime), (text) => change(s, text))
      : cueText(s.track);
    change(s, t);
    s.transcript?.update();
    if (!s.preparing && s.recent.includes(t)) refine(s);
  }
  function start(v, manual, chromeOnly = false) {
    if (!config.videoEnabled || !v || container(v)?.matches('.ad-showing,.ad-interrupting')) return;
    stop();
    const key = videoKey(v),
      selected = preferences.engine(config);
    const engine = chromeOnly || (!manual && selected === 'hybrid') ? 'chrome' : selected;
    lastAuto = key;
    const s = (session = {
      v,
      key,
      protect,
      revision: 0,
      captured: [],
      engine,
      model: config.model,
      manual,
      ctrl: new AbortController(),
      seq: 0,
      models: new Map(),
      fast: new Map(),
      refined: new Map(),
      rejected: new Set(),
      recent: [],
      disabled: new Set(),
      current: '',
      rows: [],
      warning: '',
      retryAt: 0,
      batches: 0,
      lastTry: 0,
      quietUntil: 0,
    });
    if (!yt) timer = setInterval(refresh, 1300);
    s.view = renderLayer(s, { live, showTracks, settings: () => config });
    status = '';
    const opts = { signal: s.ctrl.signal };
    v.addEventListener(
      'seeking',
      () => {
        if (session !== s) return;
        if (s.transcript?.seeking()) return;
        s.seq++;
        s.batch?.abort();
        s.quickTask?.abort();
        s.retryAt = 0;
        s.quietUntil = Date.now() + 140;
        s.recent = [];
        clearCue(s);
      },
      opts,
    );
    v.addEventListener('seeked', () => setTimeout(() => sync(s), 150), opts);
    v.addEventListener('timeupdate', () => sync(s), opts);
    v.addEventListener(
      'pause',
      () => {
        if (live(s)) {
          sync(s);
          s.view.paint();
        }
      },
      opts,
    );
    if (!yt) v.addEventListener('emptied', () => session === s && stop('视频已切换，请重新开启翻译'), opts);
    v.addEventListener('ended', () => session === s && stop('视频已结束'), opts);
    attach(s);
    if (!live(s)) return;
    decorate();
    s.view.notice(
      engine === 'hybrid'
        ? 'Chrome 先译 · Codex 仅精译本视频'
        : engine === 'ollama'
          ? '字幕翻译已开启 · ' + provider(s.model)
          : '字幕翻译已开启 · Chrome 本地',
    );
    sync(s);
    s.emptyTimer = setTimeout(() => {
      if (!live(s) || s.found || s.chinese) return;
      if (yt) {
        s.warning = '未读到字幕，请开启 CC 并选择英语或日语';
        s.view.notice(s.warning, true);
      } else warn(s, '当前视频未提供可读取的字幕轨道');
    }, 6500);
  }
  function refresh() {
    if (!active) return;
    if (!chrome.runtime?.id) {
      dispose();
      return;
    }
    if (!config.videoEnabled) {
      stop();
      button.remove();
      return;
    }
    if (session && yt && location.pathname.startsWith('/shorts/') && session.v !== player()) stop();
    if (session && !live(session)) stop('视频已切换，请重新开启翻译');
    const v = session?.v || player();
    if (yt && v) mount(v);
    if (!v) {
      button.remove();
      return;
    }
    if (
      !session &&
      pinned &&
      yt &&
      config.videoAuto &&
      !v.paused &&
      videoKey(v) !== lastAuto &&
      (location.pathname === '/watch' || location.pathname.startsWith('/shorts/'))
    ) {
      start(v, false);
    }
    if (session) {
      attach(session);
      if (session) sync(session);
    }
  }
  function snapshot() {
    const v = session?.v || player(),
      s = session;
    let detail =
      status ||
      (!v
        ? '未找到视频'
        : !yt && !tracks(v).length
          ? '需可读的英文或日文字幕轨道'
          : '可翻译已有的英文或日文字幕');
    const ad = !!(v && container(v)?.matches('.ad-showing,.ad-interrupting'));
    if (s) {
      detail = !s.found
        ? '等待字幕 · 请开启 CC'
        : s.engine === 'chrome'
          ? 'Chrome 本地翻译' + (s.matched ? ' · 按时间轴换句' : s.roll ? ' · 滚动字幕合并' : '')
          : s.engine === 'ollama'
            ? '本机 · ' + s.model
            : (s.running ? 'Codex 精译中' : 'Codex 已开启') + ' · ' + s.refined.size + ' 条精译';
      if (s.warning && (!s.found || s.failed || s.disabled.size)) detail = s.warning;
      if (s.chinese) detail = '当前为中文字幕，请在 YouTube 字幕菜单选择英语或日语';
      if (yt && cc(v)?.getAttribute('aria-pressed') === 'false') detail = 'CC 已关闭，打开字幕后继续翻译';
    }
    const history = s
      ? [...new Set([...s.recent].reverse())]
          .filter((t) => s.refined.has(t))
          .slice(0, 3)
          .map((t) => s.refined.get(t))
      : [];
    if (ad) detail = '广告播放中，正片开始后可翻译';
    return {
      available: !!v && !ad,
      enabled: config.videoEnabled,
      on: !!s,
      transcript: !!s?.transcript,
      provider: provider(config.model),
      engine: s?.engine || preferences.engine(config),
      detail,
      history,
      mode: s?.mode || preferences.mode(config),
      hybrid: !!s && preferences.engine(config) === 'hybrid',
      canRefine: !!s && (s.engine !== 'hybrid' || s.failed),
      pinned,
    };
  }
  function settings(changes, area) {
    if (area !== 'local') return;
    if (changes.hjTerms) {
      protect = glossary(changes.hjTerms.newValue);
      if (session) {
        session.protect = protect;
        session.seq++;
        session.batch?.abort();
        session.quickTask?.abort();
        session.fast.clear();
        session.refined.clear();
        session.rejected.clear();
        session.recent = [];
        session.revision++;
        session.transcript?.update(true);
        // Keep the displayed line stable, apply new vocabulary to the next cue.
        session.next = null;
      }
    }
    if (changes.ytPin) {
      pinned = !!changes.ytPin.newValue;
      if (!pinned && yt) {
        dispose();
        return;
      }
    }
    if (changes.hjConfig) {
      const old = config;
      config = preferences.normalize(changes.hjConfig.newValue);
      if (
        session &&
        (!config.videoEnabled ||
          preferences.engine(old) !== preferences.engine(config) ||
          (session.engine === 'ollama' && old.model !== config.model) ||
          (!session.manual && !config.videoAuto))
      )
        stop('设置已更新，点「译」重新开始');
      else if (session) {
        if (old.videoMode !== config.videoMode || old.display !== config.display) session.mode = null;
        session.view.place();
      }
      if (!old.videoAuto && config.videoAuto) lastAuto = undefined;
      decorate();
      refresh();
    }
  }
  function listen(msg, sender, respond) {
    if (sender.id !== chrome.runtime.id || sender.tab || !msg.videoAction) return;
    init.then(() => {
      if (!active) return;
      if (msg.videoAction === 'transcript' && session && live(session)) {
        if (session.transcript) {
          session.transcript.dispose();
          session.transcript = null;
        } else session.transcript = openTranscript(session, live);
        session.view.place();
      }
      if (msg.videoAction === 'mode' && session) {
        session.mode = (session.mode || preferences.mode(config)) === 'dual' ? 'zh' : 'dual';
        session.view.paint(true);
      }
      if (msg.videoAction === 'local' && session?.engine === 'hybrid') {
        session.engine = 'chrome';
        session.seq++;
        session.batch?.abort();
        session.failed = false;
        session.warning = '';
      }
      if (msg.videoAction === 'local' && !session) start(player(), true, true);
      if (msg.videoAction === 'refine' && session && preferences.engine(config) === 'hybrid') {
        if (session.failed) session.batches = 0;
        session.engine = 'hybrid';
        session.manual = true;
        session.failed = false;
        session.retryAt = 0;
        session.warning = '';
        refine(session);
      }
      if (msg.videoAction === 'toggle') {
        toggle();
      }
      respond(snapshot());
    });
    return true;
  }
  function dispose() {
    active = false;
    clearInterval(timer);
    lifetime.abort();
    stop();
    button.remove();
    try {
      chrome.storage.onChanged.removeListener(settings);
      chrome.runtime.onMessage.removeListener(listen);
    } catch {}
    delete globalThis.__hjVideo;
  }
  globalThis.__hjVideo = { refresh };
  chrome.storage.onChanged.addListener(settings);
  document.addEventListener(
    'yt-navigate-start',
    () => {
      stop();
      lastAuto = undefined;
    },
    { signal: lifetime.signal },
  );
  addEventListener('pagehide', () => stop(), { signal: lifetime.signal });
  const init = chrome.storage.local
    .get(['hjConfig', 'ytPin', 'hjTerms'])
    .catch(() => ({}))
    .then((p) => {
      if (!active) return;
      protect = glossary(p.hjTerms);
      config = preferences.normalize(p.hjConfig);
      pinned = !!p.ytPin;
      refresh();
      if (yt) timer = setInterval(refresh, 850);
    });
  chrome.runtime.onMessage.addListener(listen);
}
if (globalThis.__hjVideo) globalThis.__hjVideo.refresh();
else mountVideo();
