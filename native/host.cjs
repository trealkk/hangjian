#!/usr/local/bin/node
'use strict';
// Chrome starts one stdio-only process per request. No TCP listener or shell.
const origin = 'chrome-extension://gaaobopmpomnhopgbklapmfoamfobjac/';

async function dispatch(message, signal) {
  if (message?.op === 'discover') {
    const list = { op: 'models' };
    const [codex, ollama, studio] = await Promise.all([
      require('./codex.cjs').status(signal),
      require('./ollama.cjs').handle(list, signal),
      require('./studio.cjs').handle(list, signal),
    ]);
    return {
      codex,
      ollama: !ollama.error,
      studio: !studio.error,
      models: [...(ollama.models || []), ...(studio.models || [])],
    };
  }
  if (message?.op === 'models' || message?.op === 'local') {
    try {
      const adapter =
        message.op === 'local' && typeof message.model === 'string' && message.model.startsWith('lmstudio:')
          ? require('./studio.cjs')
          : require('./ollama.cjs');
      return await adapter.handle(message, signal);
    } catch {
      return { error: '本机模型连接失败' };
    }
  }
  return require('./codex.cjs').handle(message, signal);
}

function main() {
  if (process.argv[2] !== origin) return process.exit(1);
  const controller = new AbortController();
  const exit = (code) => {
    controller.abort();
    process.exit(code);
  };
  let buffer = Buffer.alloc(0),
    started = false;
  function reply(result) {
    const body = Buffer.from(JSON.stringify(result));
    const header = Buffer.alloc(4);
    header.writeUInt32LE(body.length);
    process.stdout.write(Buffer.concat([header, body]), () => exit(0));
  }

  process.stdout.on('error', () => exit(1));
  process.stdin.on('error', () => exit(1));
  process.on('SIGTERM', () => exit(0));
  process.stdin.on('end', () => exit(0));
  process.stdin.on('data', async (chunk) => {
    if (started) return;
    buffer = Buffer.concat([buffer, chunk]);
    if (buffer.length < 4) return;
    const size = buffer.readUInt32LE(0);
    if (size <= 70000 && buffer.length < size + 4) return;
    started = true;
    if (size > 70000) return reply({ error: '翻译请求过大。' });
    try {
      const message = JSON.parse(buffer.subarray(4, size + 4).toString('utf8'));
      reply(await dispatch(message, controller.signal));
    } catch {
      reply({ error: '本机连接程序未能处理请求。' });
    }
  });
}
if (require.main === module) main();
