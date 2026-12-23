'use strict';
const assert = require('node:assert/strict');
const { parseHTML } = require('linkedom');
const { parseTerms, glossary, translateWith } = require('../src/shared/glossary.js');
const { selectPlayer } = require('../src/video/detect.js');
const { srt, recordCue } = require('../src/video/transcript.js');
const { setup, wait } = require('./video.cjs');
const { preferred, provider } = require('../src/shared/models.js');
const { handle, loaded } = require('../native/studio.cjs');

async function terms() {
  const entries =
    '!API => 接口 => 区分大小写\ncloud\t云端\ncloud service => 云服务\nC++ => C++\nAnthropic => Anthropic 公司';
  const protect = glossary(entries);
  assert.equal(parseTerms(entries).length, 5);
  assert.throws(() => parseTerms('cat => 猫\nCat => 猫咪'), /重复/);
  assert.throws(() => parseTerms('hello'), /第 1 行/);
  assert(!protect('cloudy api'));
  assert.equal(protect('Cloud service').fixed, '云服务');
  assert.equal(protect('API').fixed, '接口');
  assert.equal(protect('Anthropic').fixed, 'Anthropic 公司');
  assert.equal(protect('Claude Sonnet 5.6').fixed, 'Claude Sonnet 5.6');
  const sample = 'Run C++ and API with read(x) and $x^2$ in the cloud.';
  const plan = protect(sample, ['read(x)']);
  assert(!/API|区分|C\+\+|read\(x\)|x\^2|cloud/.test(plan.masked));
  assert.equal(plan.restore(plan.masked), 'Run C++ and 接口 with read(x) and $x^2$ in the 云端.');
  assert(!plan.restore('broken'));
  const t = await translateWith(protect, 'Open API now', async (value) =>
    value.includes('⟦') ? 'broken' : { Open: '打开', now: '现在' }[value],
  );
  assert.equal(t, '打开 接口 现在');
  assert.equal(
    await translateWith(protect, 'API', () => assert.fail('exact term should be local')),
    '接口',
  );
}

function scenes() {
  const { document } = parseHTML(
    '<html><body><main><div aria-hidden="true"><video></video></div><video></video><video></video></main></body></html>',
  );
  Object.assign(global, {
    document,
    innerWidth: 1400,
    innerHeight: 800,
    location: new URL('https://www.anthropic.com/'),
  });
  const [art, bare, clip] = document.querySelectorAll('video');
  for (const v of [art, bare, clip]) {
    v.getBoundingClientRect = () => ({
      left: 0,
      right: 1280,
      top: 0,
      bottom: 767,
      width: 1280,
      height: 767,
    });
    Object.defineProperty(v, 'clientWidth', { value: 1280 });
    v.textTracks = [];
  }
  const english = { kind: 'subtitles', language: 'en-US' };
  art.textTracks = [english];
  clip.textTracks = [{ kind: 'metadata', language: 'en' }];
  assert.equal(selectPlayer(true), false);
  clip.textTracks = [english];
  assert(selectPlayer() === clip, 'captions');
  clip.muted = clip.loop = true;
  assert(!selectPlayer(true));
  clip.controls = true;
  clip.getBoundingClientRect = () => ({
    top: 1000,
    bottom: 1300,
    left: 0,
    right: 500,
    width: 500,
    height: 300,
  });
  assert(!selectPlayer(true));
  global.location = new URL('https://www.youtube.com/');
  bare.id = 'shorts-player';
  bare.parentElement.className = 'html5-video-player';
  assert(!selectPlayer(), 'feed');
  global.location = new URL('https://www.youtube.com/shorts/xyz');
  assert(selectPlayer() === bare, 'short');
}
async function video() {
  const a = setup(true, { videoEngine: 'chrome' });
  a.document.querySelector('#movie_player').className = 'html5-video-player';
  a.location.href = 'https://www.youtube.com/shorts/one';
  const result = await a.msg('toggle');
  assert(result.on);
  await wait(80);
  assert.equal(a.text(), '本地 First sentence');
  a.location.href = 'https://www.youtube.com/shorts/two';
  a.ctx.__hjVideo.refresh();
  assert(!(await a.msg('status')).on);
  assert.equal(a.record.length, 0);
  a.close();
  const b = setup(false, { videoEngine: 'chrome' }, false, 'First sentence => 第一句');
  await b.msg('toggle');
  await wait(40);
  assert.equal(b.text(), '第一句');
  assert(!b.quick.includes('First sentence'));
  await b.msg('toggle');
  b.close();
  const c = setup(false, { videoEngine: 'hybrid' });
  const chinese = { kind: 'captions', language: 'zh', mode: 'showing' };
  c.v.textTracks.push(chinese);
  assert.match((await c.msg('toggle')).detail, /选择英文或日文/);
  assert.equal(c.track.mode, 'disabled');
  assert.equal(chinese.mode, 'showing');
  assert.equal(c.record.length, 0);
  c.close();
  const s = { v: { currentTime: 1.25 }, captured: [], rows: [] };
  recordCue(s, 'Hello');
  s.v.currentTime = 2.75;
  recordCue(s, 'Again');
  s.v.currentTime = 3.2;
  recordCue(s, '');
  assert.equal(
    srt(s.captured, (t) => (t === 'Hello' ? '你好' : '')),
    '1\n00:00:01,250 --> 00:00:02,750\n你好\nHello\n\n2\n00:00:02,750 --> 00:00:03,200\nAgain\n',
  );
}
async function local() {
  const model = { type: 'llm', size_bytes: 2e9, loaded_instances: [{ id: 'qwen/qwen3-4b' }] };
  const data = {
    models: [
      model,
      { ...model, type: 'embedding' },
      { ...model, remote_host: 'example' },
      { ...model, loaded_instances: [] },
    ],
  };
  const list = loaded(data);
  assert.deepEqual(list, ['lmstudio:qwen/qwen3-4b']);
  assert.equal(provider(list[0]), 'LM Studio');
  assert.equal(preferred(['first', ...list], ''), list[0]);
  assert.equal(preferred(['first', ...list], 'first'), 'first');
  const send = async (path, body) => {
    if (path === '/api/v1/models') return data;
    assert.equal(path, '/v1/chat/completions');
    assert.equal(body.model, 'qwen/qwen3-4b');
    assert.equal(body.messages[1].content, '"Hello"');
    return { choices: [{ finish_reason: 'stop', message: { content: '你好' } }] };
  };
  const msg = { op: 'local', model: list[0], text: 'Hello' };
  assert.equal((await handle(msg, null, send)).translation, '你好');
  assert((await handle({ ...msg, model: 'lmstudio:unknown' }, null, send)).error);
}
(async () => {
  await terms();
  scenes();
  await video();
  await local();
  console.log(
    'PASS: glossary protection and recovery, article detection, Shorts navigation, SRT timing and local model selection',
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
