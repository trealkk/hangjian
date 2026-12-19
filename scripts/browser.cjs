/* global window, document, innerWidth */
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { version } = require('../package.json');

// Use real layout, text tracks and event delivery. All resources come from
// the build and fixtures. No Chrome profile, model download or native calls.
function chromeFixture(version) {
  const listeners = new Set();
  const database = {};
  const onMessage = { addListener: (f) => listeners.add(f), removeListener: (f) => listeners.delete(f) };
  const send = (message) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Missing response to ' + JSON.stringify(message))), 3000);
      for (const listen of listeners)
        listen(message, { id: 'test' }, (result) => {
          clearTimeout(timer);
          resolve(result);
        });
    });
  const video = { enabled: true, on: false, available: true, mode: 'dual', history: [], engine: 'hybrid' };
  const stub = { addListener() {}, removeListener() {} };
  Object.defineProperty(window, 'chrome', {
    value: {
      runtime: {
        id: 'test',
        onMessage,
        sendMessage: async (m) =>
          m.model ? { translation: '沿着小路走到河边。' } : { models: ['qwen3:4b'] },
        getManifest: () => ({ version }),
      },
      storage: {
        local: { get: async () => database, set: async (values) => Object.assign(database, values) },
        onChanged: stub,
      },
      scripting: { getRegisteredContentScripts: async () => [] },
      commands: { getAll: async () => [{ name: 'toggle-local', shortcut: '⌥ ⇧ Y' }] },
      permissions: { contains: async () => false },
      tabs: {
        connect: () => ({ onMessage: stub, onDisconnect: stub }),
        query: async () => [{ id: 1, url: 'https://www.youtube.com/watch?v=fixture' }],
        sendMessage: async (id, msg) => {
          if (msg.videoAction) {
            if (msg.videoAction === 'local') Object.assign(video, { on: true, engine: 'chrome' });
            if (msg.videoAction === 'toggle') video.on = !video.on;
            return video;
          }
          return { mode: msg.hj === 'local' ? 'local' : 'off' };
        },
      },
    },
  });
  Object.defineProperty(window, 'Translator', {
    value: {
      availability: async () => 'available',
      create: async () => ({ translate: async (text) => '译文 ' + text, destroy() {} }),
    },
  });
  window.fixture = { send, database };
}

async function run() {
  const browser = await chromium.launch({ channel: 'chrome', headless: true });
  try {
    const page = await browser.newPage();
    page.setDefaultTimeout(5000);
    const errors = [];
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript(chromeFixture, version);
    const root = path.resolve('dist/extension');
    const origin = 'https://fixture.invalid';
    await page.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.origin !== origin) return route.abort();
      if (url.pathname === '/player')
        return route.fulfill({ path: 'tests/player.html', contentType: 'text/html;charset=utf-8' });
      if (url.pathname === '/article')
        return route.fulfill({
          contentType: 'text/html;charset=utf-8',
          body: '<!doctype html><html lang="en"><body><main><p>We cross the bridge before sunrise and catch the morning train.</p></main></body></html>',
        });
      const type = url.pathname.endsWith('.js') ? 'text/javascript;charset=utf-8' : undefined;
      return route.fulfill({ path: path.join(root, url.pathname), contentType: type });
    });
    console.log('Checking options.html');
    await page.goto(origin + '/options.html');
    await page.waitForFunction(() => document.querySelector('#stage').innerText.includes('灯塔'));
    assert.equal(await page.locator('#version').textContent(), 'v' + version);
    if (process.env.HJ_CAPTURE)
      await page.screenshot({ path: process.env.HJ_CAPTURE + '/video.png', fullPage: true });
    await page.locator('#videoMode label').last().click();
    await page.waitForFunction(() => window.fixture.database.hjConfig?.videoMode === 'zh');
    assert(await page.locator('#srcPanel').isHidden());
    assert(!(await page.locator('#stage').innerText()).includes('We reached'));

    await page.locator('#videoMode label').first().click();
    await page.click('[data-look=warm]');
    assert.equal(await page.inputValue('#zhColor'), '#ffe1a0');
    await page.click('#undo');
    assert.equal(await page.inputValue('#zhColor'), '#ffffff');
    await page.click('#expand');
    await page.waitForSelector('dialog[open] #stage');
    await page.keyboard.press('Escape');
    await page.waitForSelector('#frame #stage');
    await page.focus('#zhSize');
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction(() => window.fixture.database.hjConfig.zhSize === 23);
    await page.click('#reset');
    await page.waitForFunction(() => window.fixture.database.hjConfig.zhSize === 22);
    await page.click('nav a[href="#reading"]');
    await page.locator('#readingStyle label').nth(1).click();
    await page.waitForSelector('#sample[data-style=soft]');
    if (process.env.HJ_CAPTURE)
      await page.screenshot({ path: process.env.HJ_CAPTURE + '/reading.png', fullPage: true });
    await page.locator('#display label').last().click();
    assert(await page.locator('#sample [lang=en]').first().isHidden());
    await page.selectOption('#localEngine', 'ollama');
    await page.waitForSelector('#detect');
    assert.equal(await page.inputValue('#localEngine'), 'chrome');
    await page.click('#detect');
    await page.selectOption('#model', 'qwen3:4b');
    await page.click('#test');
    await page.getByText(/沿着小路/).waitFor();
    await page.click('nav a[href="#reading"]');
    await page.selectOption('#localEngine', 'ollama');
    await page.waitForFunction(() => window.fixture.database.hjConfig.localEngine === 'ollama');
    await page.click('nav a[href="#models"]');
    if (process.env.HJ_CAPTURE)
      await page.screenshot({ path: process.env.HJ_CAPTURE + '/models.png', fullPage: true });
    await page.click('nav a[href="#reading"]');
    await page.locator('#display label').first().click();
    for (const width of [360, 760, 1024]) {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ colorScheme: width === 360 ? 'dark' : 'light' });
      for (const hash of ['models', 'reading', 'video']) {
        await page.click('nav a[href="#' + hash + '"]');
        await page.waitForSelector('#' + hash);
        assert(
          await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth),
          'overflow at ' + width + ' ' + hash,
        );
      }
      if (process.env.HJ_CAPTURE)
        await page.screenshot({ path: process.env.HJ_CAPTURE + '/' + width + '.png', fullPage: true });
    }
    await page.setViewportSize({ width: 400, height: 700 });
    console.log('Checking popup.html');
    await page.goto(origin + '/popup.html');
    await page.click('#primary');
    await page.getByText('还原网页原文').waitFor();
    await page.click('#refine');
    await page.getByText('关闭字幕翻译').waitFor();
    await page.click('#videoToggle');
    await page.getByText('开启字幕翻译', { exact: true }).waitFor();

    await page.setViewportSize({ width: 1000, height: 730 });
    console.log('Checking article');
    await page.goto(origin + '/article');
    const original = await page.locator('main').innerHTML();
    for (let i = 0; i < 2; i++) await page.addScriptTag({ url: origin + '/reader.js' });
    assert.deepEqual(errors, []);
    assert(await page.evaluate(() => !!globalThis.__hangjianReader));
    await page.evaluate(() => window.fixture.send({ hj: 'local' }));
    await page.locator('[data-hangjian-zh]').waitFor();
    assert.equal(await page.locator('[data-hangjian-zh]').count(), 1);
    await page.evaluate(() => window.fixture.send({ hj: 'stop' }));
    assert.equal(await page.locator('main').innerHTML(), original);

    console.log('Checking player');
    await page.goto(origin + '/player');
    await page.addScriptTag({ url: origin + '/video.js' });
    await page.evaluate(() => window.fixture.send({ videoAction: 'local' }));
    await page.waitForSelector('video[data-hj-cues]');
    await page.click('#next');
    await page.waitForFunction(() =>
      document.querySelector('video').textTracks[0].activeCues[0]?.text.includes('bridge'),
    );
    await page.evaluate(() => window.fixture.send({ videoAction: 'toggle' }));
    assert.equal(await page.locator('[data-hj-video],[data-hj-cues]').count(), 0);
    assert.equal(await page.evaluate(() => document.querySelector('video').textTracks[0].mode), 'hidden');
    assert.deepEqual(errors, []);
    console.log(
      'PASS: Chrome',
      browser.version(),
      'options, popup actions, reinjection, restore, HTML5 track change and cleanup',
    );
  } finally {
    await browser.close();
  }
}
run().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
