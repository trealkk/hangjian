'use strict';
const assert = require('node:assert/strict');
const { glossary } = require('../src/shared/glossary.js');
const { previewLine, cancelReview, reviewLine } = require('../src/video/review.js');
const { recordCue, srt } = require('../src/video/transcript.js');
async function test() {
  const protect = glossary('latency => 延迟\nGPT-4o => 自定义模型');
  for (const id of [
    'v2.4.0',
    '@dev_27',
    'Qwen3.5',
    'Claude 3.5 Sonnet',
    'Claude Code',
    'Google Gemini',
    'GitHub Copilot',
    'YouTube',
    'GPT-5.2',
  ]) {
    assert.equal(protect(id)?.fixed, id, id);
    const plan = protect('Try ' + id + ' today.');
    assert.equal(plan.restore('今天试试⟦HJ0X⟧。'), '今天试试' + id + '。');
  }
  assert.equal(protect('GPT-4o').fixed, '自定义模型');
  assert(!protect('It went from $8 to $12.'));
  assert.equal(protect('Solve $x^2 = 4$ now').masked, 'Solve ⟦HJ0X⟧ now');
  const url = protect('Open https://example.org/a, please.');
  assert.equal(url.masked, 'Open ⟦HJ0X⟧, please.');
  assert.equal(url.restore('打开【ＨＪ０Ｘ】，谢谢。'), '打开https://example.org/a，谢谢。');
  assert(!url.restore('missing marker'));
  assert(!url.restore('重复⟦HJ0X⟧和⟦HJ0X⟧'));
  const calls = [];
  let respond;
  global.chrome = {
    runtime: {
      connect: ({ name }) => {
        assert.equal(name, 'hj-subtitles');
        return {
          onMessage: {
            addListener: (f) => {
              respond = f;
            },
          },
          onDisconnect: { addListener() {} },
          postMessage: (m) => calls.push(m.texts),
          disconnect() {},
        };
      },
    },
  };
  const current = 'Lower latency matters.';
  const s = {
    engine: 'chrome',
    speech: 'en-US',
    current,
    fast: new Map([[current, '本机译文']]),
    refined: new Map(),
    protect,
    view: { paint() {} },
    revision: 0,
    rows: [],
    captured: [],
    v: { currentTime: 0 },
  };
  recordCue(s, 'This');
  s.v.currentTime = 1;
  recordCue(s, 'This is good');
  s.v.currentTime = 2;
  recordCue(s, 'This is good.');
  s.v.currentTime = 3;
  recordCue(s, 'This is different.');
  assert.equal(s.captured.length, 2);
  assert.equal(s.captured[0].at, 0);
  assert(!srt(s.captured, () => null).includes('\nThis\n'));
  const live = () => true;
  previewLine(s);
  assert.equal(s.review.text, current);
  assert.equal(calls.length, 0);
  await reviewLine(s, 'stale', live);
  assert.equal(calls.length, 0);
  const approved = s.review.id;
  s.current = 'Private next line.';
  const inFlight = reviewLine(s, approved, live);
  await reviewLine(s, approved, live);
  assert.deepEqual(calls, [['Lower ⟦HJ0X⟧ matters.']]);
  respond({ translations: ['降低⟦HJ0X⟧很重要。'] });
  await inFlight;
  assert.equal(s.review.result, '降低延迟很重要。');
  assert.equal(s.refined.size, 1);
  assert.equal(s.engine, 'chrome');
  previewLine(s);
  const late = reviewLine(s, s.review.id, live);
  cancelReview(s);
  respond({ translations: ['迟到的结果'] });
  await late;
  assert(!s.refined.has(s.current));
  assert.equal(s.review, null);
  previewLine(s);
  const bad = reviewLine(s, s.review.id, live);
  respond({ error: 'unavailable' });
  await bad;
  assert(s.review.error);
  assert.equal(s.engine, 'chrome');
  console.log(
    'PASS: names, currency, URLs, wide markers, speech revision, explicit one-line review, cancel and retry',
  );
}
test().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
