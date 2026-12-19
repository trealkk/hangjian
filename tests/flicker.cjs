'use strict';
const assert = require('node:assert/strict');
const { setup, wait } = require('./video.cjs');
const captions = [
  'Today we are learning about language models',
  'One example is a sequence of numbers',
  'These numbers help us represent each word',
  'We can then predict the next word',
];
function rolling(useTimeline) {
  const a = setup(true, { videoEngine: 'chrome' });
  const node = a.document.querySelector('.ytp-caption-window-container');
  const set = (v, ...lines) => {
    a.v.currentTime = v;
    node.innerHTML =
      '<div class="ytp-caption-window-rollup">' +
      lines
        .map(
          (t) =>
            '<span class="caption-visual-line"><span class="ytp-caption-segment">' + t + '</span></span>',
        )
        .join('') +
      '</div>';
    a.fire(a.v, 'timeupdate');
  };
  if (useTimeline) {
    const events = captions.map((text, i) => ({
      tStartMs: i * 2000,
      dDurationMs: 4400,
      segs: text.split(' ').map((t, k) => ({ utf8: (k ? ' ' : '') + t, tOffsetMs: k * 210 })),
    }));
    a.ctx.performance.getEntriesByType = () => [
      { name: 'https://www.youtube.com/api/timedtext?kind=asr&v=abc&lang=en&fmt=json3' },
    ];
    a.ctx.fetch = async () => ({
      ok: true,
      headers: { get: () => null },
      text: async () => JSON.stringify({ events }),
    });
  }
  const source = () => a.root.firstChild.firstChild.lastChild.textContent;
  return { ...a, set, source, node };
}
(async () => {
  const a = rolling(true);
  a.set(0, 'Today');
  await a.msg('toggle');
  await wait(100);
  assert.equal(a.source(), captions[0]);
  assert.deepEqual(a.quick, captions, 'prime the current line and three upcoming cues locally');
  let changes = 0,
    previous = a.source(),
    updates = 0;
  for (let i = 0; i < captions.length; i++) {
    const parts = captions[i].split(' ');
    for (let k = 1; k <= parts.length; k++) {
      a.set(i * 2 + (k - 1) * 0.23, ...(i ? [captions[i - 1]] : []), parts.slice(0, k).join(' '));
      await wait(3);
      updates++;
      assert.equal(a.node.style.opacity, '0', 'never reveal native subtitles between words');
      assert.equal(a.source(), captions[i]);
      assert.equal(a.text(), '本地 ' + a.source(), 'source and translation switch together');
      if (previous !== a.source()) changes++;
      previous = a.source();
    }
  }
  assert.equal(changes, 3);
  assert.equal(a.quick.length, 4);
  a.set(7.9);
  await wait(80);
  assert.equal(a.source(), captions[3]);
  await wait(180);
  assert.equal(a.text(), '', 'silence clears a held pair');
  a.set(0.3, 'Today we');
  await wait(10);
  assert.equal(a.source(), captions[0]);
  a.v.seeking = true;
  a.fire(a.v, 'seeking');
  assert.equal(a.text(), '');
  assert.notEqual(a.node.style.opacity, '0');
  await a.msg('toggle');
  a.close();
  console.log(
    'PASS: ' +
      updates +
      ' rolling updates, 4 full local translations, ' +
      changes +
      ' paired switches, 0 native flashes, gap expiry and seek clearing',
  );
  const b = rolling(false);
  b.set(2, captions[0], 'One');
  await b.msg('toggle');
  await wait(90);
  assert.equal(b.source(), captions[0]);
  for (const text of [
    'One example',
    'One example is',
    'One example is a',
    'One example is a sequence',
    captions[1],
  ]) {
    b.set(b.v.currentTime + 0.18, captions[0], text);
    await wait(60);
    assert.equal(b.node.style.opacity, '0');
    assert.equal(b.source(), captions[0]);
  }
  b.set(4, captions[1], 'These');
  await wait(85);
  assert.equal(b.source(), captions[1]);
  assert.equal(b.quick.length, 2);
  b.v.paused = true;
  b.set(5, captions[1], captions[2]);
  await wait(75);
  assert.equal(b.source(), captions[2]);
  await b.msg('toggle');
  b.close();
  const c = rolling(false);
  let release;
  c.ctx.Translator.create = async () => ({
    destroy() {},
    translate: (t) =>
      t === captions[1] ? new Promise((resolve) => (release = resolve)) : Promise.resolve('快译 ' + t),
  });
  c.set(2, captions[0], 'One');
  await c.msg('toggle');
  await wait(70);
  c.set(4, captions[1], 'These');
  await wait(100);
  assert.equal(c.source(), captions[0]);
  assert.equal(c.node.style.opacity, '0');
  release('第二句');
  await wait(10);
  assert.equal(c.text(), '第二句');
  assert.equal(c.source(), captions[1]);
  c.button.setAttribute('aria-pressed', 'false');
  c.fire(c.v, 'timeupdate');
  assert.equal(c.text(), '');
  await c.msg('toggle');
  c.close();
  const d = setup(true);
  const status = await d.msg('local');
  await wait(75);
  assert.equal(status.engine, 'chrome');
  assert(status.canRefine);
  assert.equal(d.record.length, 0);
  assert.equal(d.text(), '本地 First sentence');
  await d.msg('toggle');
  d.close();
  console.log('PASS: no-timeline rollover, paused transcript, delayed translator and CC off');
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
