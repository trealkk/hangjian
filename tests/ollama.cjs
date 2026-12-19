const assert = require('node:assert/strict'),
  { spawn } = require('node:child_process');
const { handle, localModels } = require('../native/ollama.cjs');
const fixture = { name: 'qwen3:4b', size: 5e9, details: { format: 'gguf' }, capabilities: ['completion'] };
const models = [
  fixture,
  { ...fixture, name: 'gpt:cloud' },
  { ...fixture, name: 'remote', remote_host: 'elsewhere' },
  { ...fixture, name: 'embed', capabilities: ['embedding'] },
  { ...fixture, name: 'ali', remote_model: 'ali:8b' },
];
function probe(msg) {
  return new Promise((resolve, reject) => {
    const p = spawn(process.execPath, [
      './native/host.cjs',
      'chrome-extension://gaaobopmpomnhopgbklapmfoamfobjac/',
    ]);
    const b = Buffer.from(JSON.stringify(msg)),
      h = Buffer.alloc(4);
    h.writeUInt32LE(b.length);
    let r = Buffer.alloc(0);
    p.stdout.on('data', (x) => (r = Buffer.concat([r, x])));
    p.on('error', reject);
    p.on('close', () => {
      try {
        resolve(JSON.parse(r.subarray(4)));
      } catch (e) {
        reject(e);
      }
    });
    p.stdin.write(Buffer.concat([h, b]));
  });
}
(async () => {
  assert.deepEqual(localModels({ models }), ['qwen3:4b']);
  const mock = async (path) => (path === '/api/tags' ? { models } : { message: { content: '你好' } });
  const m = { op: 'local', model: 'qwen3:4b', text: 'Hi' };
  assert.equal((await handle(m, null, mock)).translation, '你好');
  assert((await handle({ ...m, model: 'ali' }, null, mock)).error);
  assert(
    (
      await handle(m, null, async (p) =>
        p === '/api/tags' ? { models } : { message: { content: '<think>bad' } },
      )
    ).error,
  );
  console.log('PASS: only named, locally installed models. No thinking output.');
  if (process.argv.includes('--live')) {
    const r = await probe({ op: 'models' });
    console.log(r);
    assert(r.models?.includes('deepseek-r1:8b'));
    for (const text of ['Our journey begins at the old library.', 'Please take a seat near the window.']) {
      const now = Date.now(),
        result = await probe({ ...m, model: 'deepseek-r1:8b', text });
      console.log(result, Date.now() - now);
      assert.match(result.translation || '', /\p{Script=Han}/u);
    }
  }
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
