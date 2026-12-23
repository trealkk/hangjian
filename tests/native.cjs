const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { valid, unpack } = require('../native/codex.cjs');
const origin = 'chrome-extension://gaaobopmpomnhopgbklapmfoamfobjac/';

function frame(message) {
  const bytes = Buffer.from(JSON.stringify(message));
  const header = Buffer.alloc(4);
  header.writeUInt32LE(bytes.length);
  return Buffer.concat([header, bytes]);
}

function request(payload, caller = origin) {
  return new Promise((resolve, reject) => {
    const proc = spawn(process.execPath, ['./native/host.cjs', caller], { timeout: 125000 });
    const chunks = [];
    proc.on('error', reject);
    proc.stdout.on('data', (chunk) => chunks.push(chunk));
    proc.stderr.pipe(process.stderr);
    proc.on('close', (code) => {
      try {
        const response = Buffer.concat(chunks);
        if (caller !== origin) {
          assert.equal(code, 1);
          assert.equal(response.length, 0);
          resolve();
          return;
        }
        assert.equal(code, 0);
        assert.equal(response.length - 4, response.readUInt32LE(0));
        resolve(JSON.parse(response.subarray(4)));
      } catch (e) {
        reject(e);
      }
    });
    if (caller === origin) {
      proc.stdin.write(payload.subarray(0, 2));
      proc.stdin.write(payload.subarray(2));
    }
  });
}

(async () => {
  assert(!valid(['a'.repeat(5401)]));
  assert(!valid([]));
  assert(!valid([null]));
  assert.throws(() => unpack('{"items":[{"id":0,"text":"x"},{"id":0,"text":"y"}]}', 2));
  assert.deepEqual(unpack('{"items":[{"id":1,"text":"乙"},{"id":0,"text":"甲"}]}', 2), ['甲', '乙']);
  await request(null, 'chrome-extension://other/');
  const badHeader = Buffer.alloc(4);
  badHeader.writeUInt32LE(70001);
  assert.match((await request(badHeader)).error, /过大/);
  assert.match((await request(frame({ op: 'translate', texts: [] }))).error, /格式/);
  const ping = await request(frame({ op: 'ping' }));
  if (!ping.ok) assert.match(ping.error, /未找到.*Codex/);
  if (process.argv.includes('--discover')) {
    const info = await request(frame({ op: 'discover' }));
    assert(['chatgpt', 'signedOut', 'missing', 'ready', 'unknown', 'apiKey'].includes(info.codex));
    assert(Array.isArray(info.models));
    console.log('Detected', info.codex, info.models.length, 'local models');
  }
  if (process.argv.includes('--live')) {
    const out = await request(
      frame({
        op: 'translate',
        texts: ['The hillside library has a reading room above the trees.', 'Browse the shelves'],
      }),
    );
    assert(!out.error, out.error);
    assert(out.translations.length === 2 && out.translations.every((x) => /\p{Script=Han}/u.test(x)));
  }
  console.log('PASS: native origin, frame limits, response ordering, invalid input and ping', ping);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
