'use strict';
const { parseHTML } = require('linkedom');
const vm = require('node:vm'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
function setup(yt = false, settings = {}, broken = false, terms = '') {
  const { window, document } = parseHTML(
    '<html><head></head><body><div id="movie_player"><video></video><div class="ytp-caption-window-container"><span class="ytp-caption-segment">First sentence</span></div><div class="ytp-right-controls"><button aria-pressed="false" class="ytp-subtitles-button">CC</button></div></div></body></html>',
  );
  const v = document.querySelector('video'),
    button = document.querySelector('button'),
    track = new window.EventTarget();
  const cues = ['First sentence', 'Next sentence', 'Later sentence'].map((text, i) => ({
    text,
    startTime: i * 4,
    endTime: i * 4 + 4,
  }));
  Object.assign(track, {
    mode: 'disabled',
    language: 'en',
    kind: 'subtitles',
    activeCues: [cues[0]],
    cues,
  });
  for (const [k, value] of Object.entries({
    currentTime: 0,
    clientWidth: 800,
    clientHeight: 400,
    paused: false,
    seeking: false,
    ended: false,
    currentSrc: 'mock.mp4',
    textTracks: [track],
  }))
    Object.defineProperty(v, k, { value, writable: true });
  v.getBoundingClientRect = () => ({ width: 800, height: 400, left: 0, top: 0, right: 800, bottom: 400 });
  button.onclick = () =>
    button.setAttribute('aria-pressed', String(button.getAttribute('aria-pressed') !== 'true'));
  const root = document.createElement('div');
  const proto = window.Element.prototype,
    shadow = proto.attachShadow;
  proto.attachShadow = () => {
    root.replaceChildren();
    return root;
  };
  if (!root.style.getPropertyPriority) Object.getPrototypeOf(root.style).getPropertyPriority = () => '';
  const record = [],
    quick = [];
  let listen, change;
  const chrome = {
    runtime: { id: 'hj', onMessage: { addListener: (f) => (listen = f), removeListener() {} } },
    storage: {
      local: { get: async () => ({ ytPin: yt, hjConfig: settings, hjTerms: terms }) },
      onChanged: { addListener: (f) => (change = f), removeListener() {} },
    },
  };
  const location = new URL(yt ? 'https://www.youtube.com/watch?v=abc' : 'https://example.org/player');
  const ctx = {
    chrome,
    document,
    console,
    AbortController,
    location,
    URL,
    innerWidth: 1200,
    innerHeight: 800,
    isSecureContext: true,
    addEventListener() {},
    setInterval() {},
    clearInterval() {},
    setTimeout,
    clearTimeout,
    MutationObserver: window.MutationObserver,
    ResizeObserver: class {
      observe() {}
      disconnect() {}
    },
    performance: { getEntriesByType: () => [] },
    Translator: {
      availability: async () => 'available',
      create: async () => ({
        destroy() {},
        translate: async (text) => {
          quick.push(text);
          return '本地 ' + text;
        },
      }),
    },
  };
  chrome.runtime.connect = ({ name: type }) => {
    let receive;
    const controller = new AbortController();
    return {
      onMessage: { addListener: (f) => (receive = f) },
      onDisconnect: { addListener() {} },
      disconnect: () => controller.abort(),
      postMessage(data) {
        record.push({ type, data, signal: controller.signal, resolve: receive });
        if (broken) receive({ error: 'offline' });
      },
    };
  };
  vm.runInNewContext(fs.readFileSync('dist/extension/video.js', 'utf8'), ctx);
  const msg = (videoAction) => new Promise((resolve) => listen({ videoAction }, { id: 'hj' }, resolve));
  const fire = (node, name) => node.dispatchEvent(new window.Event(name));
  return {
    v,
    ctx,
    root,
    location,
    document,
    button,
    record,
    quick,
    msg,
    fire,
    update: (c) => change({ hjConfig: { newValue: c } }, 'local'),
    cue(i) {
      v.currentTime = i * 4;
      track.activeCues = [cues[i]];
      fire(track, 'cuechange');
    },
    track,
    text: () => root.firstChild.firstChild.firstChild.textContent,
    close: () => {
      proto.attachShadow = shadow;
    },
  };
}
module.exports = { setup, wait };
if (require.main === module)
  (async () => {
    const a = setup();
    assert.equal((await a.msg('status')).on, false);
    assert.equal((await a.msg('toggle')).engine, 'hybrid');
    await wait(20);
    assert.equal(a.text(), '本地 First sentence');
    assert.equal(a.record.length, 1);
    assert.equal(a.record[0].type, 'hj-subtitles');
    assert.deepEqual([...a.record[0].data.texts], ['First sentence', 'Next sentence', 'Later sentence']);
    a.cue(1);
    await wait(15);
    assert.equal(a.text(), '本地 Next sentence');
    a.record[0].resolve({ translations: ['第一句', '下一句', '后来'] });
    await wait(10);
    assert.equal(a.text(), '本地 Next sentence', 'Do not replace an already visible pair during playback');
    a.v.paused = true;
    a.fire(a.v, 'pause');
    assert.equal(a.text(), '下一句');
    assert.equal((await a.msg('mode')).mode, 'zh');
    assert.equal(a.root.firstChild.firstChild.lastChild.textContent, '');
    assert.equal((await a.msg('status')).history[0], '下一句');
    a.cue(2);
    await wait(10);
    assert.equal(a.text(), '后来');
    a.update({ zhSize: 35 });
    assert.equal(a.text(), '后来');
    assert.equal(a.record.length, 1);
    await a.msg('toggle');
    assert.equal(a.track.mode, 'disabled');
    assert(!a.document.querySelector('[data-hj-video]'));
    await a.msg('toggle');
    await wait(20);
    a.fire(a.v, 'seeking');
    assert(a.record[1].signal.aborted);
    assert.equal(a.text(), '');
    a.v.currentSrc = 'changed.mp4';
    a.ctx.__hjVideo.refresh();
    assert(!(await a.msg('status')).on);
    a.close();
    const b = setup(true, { videoAuto: true });
    assert.equal((await b.msg('status')).engine, 'chrome');
    await wait(100);
    assert.equal(b.record.length, 0);
    assert.equal(b.button.getAttribute('aria-pressed'), 'true');
    assert(b.document.querySelector('button[data-hj-video]'));
    assert.equal(b.text(), '本地 First sentence');
    assert.equal((await b.msg('refine')).engine, 'hybrid');
    assert.equal(b.record.length, 1);
    b.location.search = '?v=def';
    b.ctx.__hjVideo.refresh();
    assert(b.record[0].signal.aborted);
    assert.equal((await b.msg('status')).engine, 'chrome');
    await b.msg('toggle');
    b.ctx.__hjVideo.refresh();
    assert.equal((await b.msg('status')).on, false);
    b.close();
    const c = setup(false, {}, true);
    await c.msg('toggle');
    await wait(20);
    assert.match((await c.msg('status')).detail, /暂停/);
    assert.equal(c.text(), '本地 First sentence');
    await c.msg('toggle');
    c.close();
    const d = setup(false, { localEngine: 'ollama', model: 'qwen3:4b', videoEngine: 'follow' });
    await d.msg('toggle');
    await wait(20);
    assert.equal(d.record[0].type, 'hj-model');
    assert.equal(d.record[0].data.model, 'qwen3:4b');
    d.record[0].resolve({ translation: '本机试译' });
    await wait(10);
    assert.equal(d.text(), '本地 First sentence');
    d.v.paused = true;
    d.fire(d.v, 'pause');
    assert.equal(d.text(), '本机试译');
    await d.msg('toggle');
    d.close();
    const e = setup(true);
    e.document.querySelector('.ytp-caption-segment').textContent = '这是中文字幕';
    await e.msg('toggle');
    await wait(120);
    assert.match((await e.msg('status')).detail, /中文字幕/);
    assert.equal(e.record.length, 0);
    assert.equal(e.quick.length, 0);
    e.document.querySelector('.ytp-caption-segment').textContent = 'Hello world';
    e.ctx.__hjVideo.refresh();
    await wait(130);
    assert.equal(e.record[0].type, 'hj-subtitles');
    assert.equal((await e.msg('local')).engine, 'chrome');
    assert(e.record[0].signal.aborted);
    assert.equal(e.text(), '本地 Hello world');
    await e.msg('toggle');
    e.close();
    const f = setup(true);
    const events = [
      { tStartMs: 0, dDurationMs: 2500, segs: [{ utf8: 'First sentence' }] },
      { tStartMs: 2700, dDurationMs: 2000, segs: [{ utf8: 'Upcoming speech' }] },
    ];
    const resource = 'https://www.youtube.com/api/timedtext?v=abc&lang=en&fmt=json3';
    f.ctx.performance.getEntriesByType = () => [
      { name: resource },
      { name: resource.replace('abc', 'another') },
      { name: resource.replace('www.youtube.com', 'example.org') },
    ];
    f.ctx.fetch = async (url) => {
      assert.equal(url, resource);
      return { ok: true, headers: { get: () => null }, text: async () => JSON.stringify({ events }) };
    };
    await f.msg('toggle');
    await wait(130);
    assert.deepEqual([...f.record[0].data.texts], ['First sentence', 'Upcoming speech']);
    assert(f.quick.includes('Upcoming speech'));
    await f.msg('toggle');
    f.close();
    console.log(
      'PASS: Chinese track detection, no upload, manual local-only, current-video timeline, pretranslation',
    );
    console.log(
      'PASS: parallel captions, lookahead, late response, live styling, restore, seek/next cancel, YouTube auto local-only, explicit upgrade, fallback, Ollama',
    );
  })().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
