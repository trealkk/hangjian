'use strict';
const assert = require('node:assert/strict');
let scripts = [],
  grant = false,
  pinned = false,
  removed = 0;
const chrome = {
  permissions: {
    request: async () => grant,
    remove: async () => {
      removed++;
    },
  },
  storage: {
    local: {
      set: async (v) => {
        pinned = v.ytPin;
      },
    },
  },
  tabs: { query: async () => [] },
  scripting: {
    getRegisteredContentScripts: async ({ ids } = {}) => scripts.filter((r) => !ids || ids.includes(r.id)),
    registerContentScripts: async (list) => scripts.push(...list),
    unregisterContentScripts: async ({ ids }) => {
      scripts = scripts.filter((r) => !ids.includes(r.id));
    },
  },
};
global.chrome = chrome;
const HJ = { ...require('../src/shared/settings.js'), ...require('../src/shared/sites.js') };
(async () => {
  assert.equal(HJ.engine(HJ.base), 'hybrid');
  assert.equal(HJ.base.videoAuto, false);
  assert.equal(HJ.base.localEngine, 'chrome');
  assert.equal(HJ.mode(HJ.normalize({ display: 'zh' })), 'zh');
  const bad = HJ.normalize({ videoEngine: 'remote', background: 'red', zhSize: 140, videoAuto: 'true' });
  assert.equal(bad.videoAuto, false);
  assert.equal(bad.zhSize, 42);
  assert.equal(bad.background, HJ.base.background);
  assert.equal(await HJ.pin(true), false);
  assert(!pinned);
  assert(!scripts.length);
  grant = true;
  await HJ.pin(true);
  await HJ.pin(true);
  assert.equal(scripts.length, 1);
  assert.equal(scripts[0].matches[0], 'https://www.youtube.com/*');
  assert(!scripts[0].js.includes('reader.js'));
  scripts.push({ id: 'reader', matches: [HJ.youTube] });
  await HJ.pin(false);
  assert(!pinned);
  assert.equal(removed, 0);
  assert.equal(scripts[0].id, 'reader');
  scripts = [];
  await HJ.releaseOrigin(HJ.youTube);
  assert.equal(removed, 1);
  console.log(
    'PASS: settings, permission denied, YouTube pin isolation, idempotent registration, shared site access',
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
