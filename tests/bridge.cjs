const assert = require('node:assert/strict');
const {
  translateArticle,
  translateCaptions,
  translateLocal,
  remember,
  createTranslator,
} = require('../src/shared/translation.js');
const { at, selectCues } = require('../src/video/batch.js');

let request,
  calls = 0;
global.chrome = {
  runtime: {
    connect({ name }) {
      calls++;
      const state = (request = { name, closed: 0 });
      return {
        onMessage: { addListener: (f) => (state.reply = f) },
        onDisconnect: { addListener: (f) => (state.end = f) },
        disconnect() {
          state.closed++;
          state.end();
        },
        postMessage(data) {
          state.data = data;
        },
      };
    },
  },
};

(async () => {
  const controller = new AbortController();
  const first = translateCaptions(['Hello'], controller.signal);
  assert.equal(request.name, 'hj-subtitles');
  controller.abort();
  request.reply({ translations: ['迟到的翻译'] });
  await assert.rejects(first, /已停止/);
  assert.equal(request.closed, 1);
  await assert.rejects(translateLocal('local', 'hello', controller.signal), /已停止/);
  assert.equal(calls, 1);
  const short = translateArticle(['First', 'Second']);
  assert.equal(request.name, 'hj-translate');
  request.reply({ translations: ['一'] });
  await assert.rejects(short, /不完整/);
  const lost = translateLocal('demo', 'Hello');
  request.end();
  await assert.rejects(lost, /无法连接/);
  const empty = translateLocal('demo', 'Hello');
  request.reply({ translation: ' ' });
  await assert.rejects(empty, /没有返回/);
  const ok = translateArticle(['Example']);
  request.reply({ translations: ['例子'] });
  assert.deepEqual(await ok, ['例子']);
  const memo = new Map();
  for (let i = 0; i < 800; i++) remember(memo, i, 'value');
  remember(memo, 5, 'updated');
  assert.equal(memo.size, 800);
  remember(memo, 800, 'new entry');
  assert(!memo.has(0));
  assert.equal(memo.size, 800);

  // A pack may finish loading after the previous page has been closed.
  let created = 0,
    destroyed = 0;
  const job = new AbortController();
  global.Translator = {
    availability: async () => 'downloadable',
    create: async () => {
      created++;
      job.abort();
      return {
        destroy() {
          destroyed++;
        },
      };
    },
  };
  assert.equal(await createTranslator('en', job.signal, { installedOnly: true }), null);
  assert.equal(created, 0);
  await assert.rejects(createTranslator('en', job.signal), { name: 'AbortError' });
  assert.equal(destroyed, 1);
  const rows = Array.from({ length: 100 }, (_, i) => ({ at: i, text: 'sentence ' + i }));
  const s = { current: rows[1].text, rows, found: true, refined: new Map([[rows[2].text, '已译']]) };
  assert.equal(at(rows, -1), -1);
  assert.equal(at(rows, 1.2), 1);
  assert.equal(at(rows, 200), 99);
  const cloud = selectCues(s, true, 1);
  assert.equal(cloud.length, 24);
  assert.deepEqual(cloud.slice(0, 2), ['sentence 1', 'sentence 3']);
  assert.deepEqual(selectCues(s, false, 1), ['sentence 1']);
  const large = rows.map((row) => ({ ...row, text: row.text + 'x'.repeat(580) }));
  assert(selectCues({ ...s, rows: large }, true, 1).join('').length <= 6100);
  assert.deepEqual(selectCues({ ...s, rows: [], recent: ['hello', 'hello', '你好'] }, true, 1), [
    'hello',
    'sentence 1',
  ]);
  console.log(
    'PASS: cancellation, disconnect, malformed replies, delayed model cleanup, cache and cue limits',
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
