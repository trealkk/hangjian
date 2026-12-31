const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const { siteId, youTube } = require('../src/shared/sites.js');

function event() {
  const listeners = [];
  return {
    addListener: (f) => listeners.push(f),
    emit: (...args) => Promise.all(listeners.map((f) => f(...args))),
  };
}
(async () => {
  const site = 'https://example.org/*',
    off = 'https://news.example.org/*';
  const id = await siteId(site),
    disabled = await siteId(off),
    video = 'hj-youtube-captions';
  const saved = { ytPin: true, autoMigrated: true, [id]: true, [disabled]: false };
  let writes = 0;
  const scripts = new Map([
    [id, { id, matches: [site], js: ['config.js', 'reader.js', 'auto.js'] }],
    [disabled, { id: disabled, matches: [off], js: ['config.js', 'reader.js', 'auto.js'] }],
    [video, { id: video, matches: [youTube], js: ['config.js', 'subtitles.js', 'youtube.js', 'video.js'] }],
  ]);
  const update = async (list) => {
    writes++;
    for (const row of list) scripts.set(row.id, row);
  };
  const injected = [],
    messages = [];
  const chrome = {
    permissions: {
      getAll: async () => ({ origins: [site, off, youTube, 'https://*/*', 'http://localhost/*'] }),
    },
    runtime: {
      id: 'unit',
      onMessage: event(),
      onConnect: event(),
      onInstalled: event(),
      onStartup: event(),
    },
    storage: { local: { get: async () => saved, set: async (patch) => Object.assign(saved, patch) } },
    commands: { onCommand: event() },
    tabs: {
      onUpdated: event(),
      sendMessage: async (id, msg) => {
        messages.push(msg.hj);
        if (messages.length === 1) throw Error('not injected');
        return { mode: 'off' };
      },
    },
    scripting: {
      getRegisteredContentScripts: async ({ ids } = {}) =>
        Array.from(scripts.values()).filter((r) => !ids || ids.includes(r.id)),
      registerContentScripts: update,
      updateContentScripts: update,
      unregisterContentScripts: async ({ ids }) => ids.forEach((key) => scripts.delete(key)),
      executeScript: async ({ files }) => injected.push(...files),
    },
  };
  const warnings = [];
  vm.runInNewContext(fs.readFileSync('dist/extension/worker.js', 'utf8'), {
    chrome,
    crypto,
    TextEncoder,
    console: { warn: (...args) => warnings.push(args) },
  });
  await chrome.runtime.onInstalled.emit();
  assert.equal(scripts.size, 2);
  assert.deepEqual([...scripts.get(id).js], ['reader.js', 'auto.js']);
  assert.deepEqual([...scripts.get(video).js], ['video.js']);
  assert.equal(scripts.get(id).runAt, 'document_start');
  assert.equal(scripts.get(video).runAt, 'document_idle');
  const count = writes;
  await chrome.runtime.onStartup.emit();
  assert.equal(writes, count);
  assert(!scripts.has(await siteId(youTube)));
  assert.deepEqual(warnings, []);
  await chrome.commands.onCommand.emit('toggle-local', { id: 1 });
  assert.deepEqual(injected, ['reader.js']);
  assert.deepEqual(messages, ['status', 'status', 'toggle'], 'confirm injection before toggling once');
  await chrome.commands.onCommand.emit('translate-selection', { id: 1 });
  assert.deepEqual(messages.slice(3), ['status', 'selection']);
  assert.deepEqual(injected, ['reader.js']);
  for (const script of scripts.values())
    for (const file of script.js) assert(fs.existsSync('dist/extension/' + file));
  console.log(
    'PASS: upgrade previous scripts, preserve opt-outs, separate YouTube access, repeat startup, shortcut',
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
