/* global window, document, innerWidth, location, Element, VTTCue */
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright-core');
const { version } = require('../package.json');

// Use real layout, text tracks and event delivery. All resources come from
// the build and fixtures. No Chrome profile, model download or native calls.
function chromeFixture(version) {
  const originURL = (name) => 'chrome-extension://test/' + name;
  const listeners = new Set();
  const database = {};
  const onMessage = { addListener: (f) => listeners.add(f), removeListener: (f) => listeners.delete(f) };
  const send = (message) =>
    new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Missing response to ' + JSON.stringify(message))), 3000);
      for (const listen of listeners)
        listen(message, { id: 'test', url: originURL('popup.html') }, (result) => {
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
          m.model
            ? { translation: '沿着小路走到河边。' }
            : { codex: 'chatgpt', ollama: true, models: ['deepseek-r1:8b', 'qwen3:4b'] },
        getManifest: () => ({ version }),
        getURL: originURL,
      },
      storage: {
        local: { get: async () => database, set: async (values) => Object.assign(database, values) },
        onChanged: stub,
      },
      scripting: {
        getRegisteredContentScripts: async () => [],
        executeScript: async ({ func, args }) => {
          const v = document.createElement('video');
          v.width = 1280;
          v.height = 767;
          v.muted = true;
          v.setAttribute('aria-hidden', 'true');
          document.body.append(v);
          window.fixture.probe = func(...args);
          return [{ result: window.fixture.probe }];
        },
      },
      commands: {
        getAll: async () => [
          { name: 'toggle-local', shortcut: '⌥ ⇧ Y' },
          { name: 'translate-selection', shortcut: '⌥ ⇧ X' },
        ],
      },
      permissions: { contains: async () => false },
      tabs: {
        connect: () => ({ onMessage: stub, onDisconnect: stub }),
        query: async () => [
          {
            id: 1,
            url:
              location.hash === '#new'
                ? 'chrome://newtab/'
                : location.hash.startsWith('#x')
                  ? 'https://x.com/home'
                  : location.hash === '#story'
                    ? 'https://www.anthropic.com/'
                    : 'https://www.youtube.com/watch?v=fixture',
          },
        ],
        sendMessage: async (id, msg) => {
          if (msg.videoAction) {
            if (location.hash === '#x-speech') {
              video.canListen = true;
              if (msg.videoAction === 'listenEn')
                Object.assign(video, { speech: true, on: true, engine: 'chrome', canReview: true });
              if (msg.videoAction === 'previewLine')
                video.review = { id: 'current', text: 'A calm morning.', local: '一个宁静的早晨。' };
              if (msg.videoAction === 'reviewLine' && msg.reviewId === video.review?.id)
                video.review.result = '清晨很安静。';
              if (msg.videoAction === 'cancelReview') video.review = null;
            }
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
      create: async () => ({
        translate: async (text) => {
          window.fixture.calls.push(text);
          if (window.fixture.failOnce === text) {
            window.fixture.failOnce = null;
            throw Error('Transient failure');
          }
          if (window.fixture.slow === text)
            await new Promise((resolve) => {
              window.fixture.resume = resolve;
            });
          return '译文 ' + text;
        },
        destroy() {},
      }),
    },
  });
  window.fixture = { send, database, calls: [] };
  const original = Element.prototype.attachShadow;
  Element.prototype.attachShadow = function (opts) {
    return original.call(
      this,
      this.hasAttribute('data-hj-video') || this.hasAttribute('data-hangjian-selection')
        ? { mode: 'open' }
        : opts,
    );
  };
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
      // Use an intercepted origin to exercise the actual repository breadcrumb rules offline.
      if (url.href === 'https://github.com/example/reader/settings')
        return route.fulfill({ path: 'tests/settings.html', contentType: 'text/html;charset=utf-8' });
      if (url.href === 'https://x.com/home')
        return route.fulfill({
          contentType: 'text/html;charset=utf-8',
          body: '<!doctype html><main><article><div data-testid="videoPlayer" style="width:518px;height:291px;position:relative"><div data-testid="videoComponent"><video width="518" height="291" aria-label="Embedded video" loop muted></video></div></div></article></main>',
        });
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
    await page.waitForSelector('#reading');
    await page.click('nav a[href="#video"]');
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
    assert.equal(await page.inputValue('#model'), 'qwen3:4b');
    await page.click('#detect');
    await page.waitForSelector('#useBoth:enabled');
    await page.click('#test');
    await page.getByText(/沿着小路/).waitFor();
    await page.click('#useBoth');
    await page.waitForFunction(() => window.fixture.database.hjConfig.videoEngine === 'ollama');
    await page.click('nav a[href="#reading"]');
    assert.equal(await page.inputValue('#localEngine'), 'ollama');
    await page.waitForFunction(() => window.fixture.database.hjConfig.localEngine === 'ollama');
    await page.click('nav a[href="#models"]');
    if (process.env.HJ_CAPTURE)
      await page.screenshot({ path: process.env.HJ_CAPTURE + '/models.png', fullPage: true });
    await page.click('nav a[href="#reading"]');
    await page.locator('#display label').first().click();
    await page.click('nav a[href="#terms"]');
    await page.fill('#termList', '!API => 接口\nAI safety\t人工智能安全\t研究');
    await page.click('#saveTerms');
    await page.getByText(/已保存。已开启/).waitFor();
    await page.fill('#termFrom', 'cloud');
    await page.fill('#termTo', '云端');
    await page.click('#entry button');
    await page.waitForFunction(() => window.fixture.database.hjTerms.includes('cloud => 云端'));
    await page.fill('#termList', 'malformed');
    await page.click('#saveTerms');
    await page.getByText(/第 1 行/).waitFor();
    await page.click('#undoTerms');
    assert.match(await page.inputValue('#termList'), /云端/);
    if (process.env.HJ_CAPTURE)
      await page.screenshot({ path: process.env.HJ_CAPTURE + '/terms.png', fullPage: true });
    for (const width of [360, 760, 1024]) {
      await page.setViewportSize({ width, height: 800 });
      await page.emulateMedia({ colorScheme: width === 360 ? 'dark' : 'light' });
      for (const hash of ['models', 'terms', 'reading', 'video']) {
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
    await page.goto(origin + '/popup.html?scene=new#new');
    await page.waitForSelector('#trialRun:enabled');
    assert(await page.locator('main').isHidden());
    assert.equal(await page.evaluate(() => window.fixture.calls.length), 0);
    await page.click('#trialRun');
    await page.getByText('译文 The last train leaves at 8:30 tonight.').waitFor();
    await page.click('[data-lang=ja]');
    await page.click('#trialRun');
    await page.getByText('译文 今夜の最終電車は8時半に出発します。').waitFor();
    await page.click('[data-lang=en]');
    assert.equal(await page.evaluate(() => window.fixture.calls.length), 2);
    if (process.env.HJ_CAPTURE)
      await page.locator('body').screenshot({ path: process.env.HJ_CAPTURE + '/trial.png' });
    await page.goto(origin + '/popup.html#story');
    await page.click('#trialToggle');
    await page.waitForSelector('#trialRun:enabled');
    await page.click('#trialExit');
    await page.waitForSelector('#primary:enabled');
    await page.waitForFunction(() => window.fixture.probe === false);
    assert(await page.locator('#videoSection').isHidden());
    assert.equal(await page.locator('#selectionKey').innerText(), '⌥ ⇧ X');
    if (process.env.HJ_CAPTURE) await page.screenshot({ path: process.env.HJ_CAPTURE + '/popup.png' });
    await page.goto(origin + '/popup.html');
    await page.waitForSelector('#videoSection');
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

    console.log('Checking dynamic pages, glossary and code');
    await page.evaluate(() => {
      const p = document.querySelector('main p');
      p.textContent = 'This sentence stays here. The second one changes.';
      window.fixture.database.hjTerms = '!API => 接口';
    });
    await page.evaluate(() => window.fixture.send({ hj: 'local' }));
    await page.waitForSelector('[data-hangjian-zh]');
    const count = await page.evaluate(() => window.fixture.calls.length);
    await page.evaluate(() => {
      document.querySelector('p').firstChild.data =
        'This sentence stays here. Only the last words changed.';
    });
    await page.locator('[data-hangjian-zh]').filter({ hasText: 'last words changed' }).waitFor();
    assert.equal(await page.evaluate(() => window.fixture.calls.length), count + 1);
    await page.evaluate(() => {
      document.querySelector('p').firstChild.data = 'This sentence stays here. The second one changes.';
    });
    await page.locator('[data-hangjian-zh]').filter({ hasText: 'second one changes' }).waitFor();
    assert.equal(await page.evaluate(() => window.fixture.calls.length), count + 1);
    await page.evaluate(() => {
      document.querySelector('p').innerHTML =
        'Try <code>readFile(x)</code> with <math><mi>z</mi></math> in this example.';
    });
    await page.locator('[data-hangjian-zh]').filter({ hasText: 'readFile(x)' }).waitFor();
    assert(!(await page.evaluate(() => window.fixture.calls.some((t) => t.includes('readFile')))));
    await page.evaluate(() => window.fixture.send({ hj: 'stop' }));
    console.log('Checking selection, cancellation, sensitive fields and isolated local translation');
    await page.goto(origin + '/article');
    await page.evaluate(() => {
      window.fixture.database.hjTerms = 'coast => 海岸';
      document.querySelector('main').innerHTML =
        '<p>coast</p><p id="slow">Slow sentence</p><p id="fast">swift response</p><form><p>PRIVATE draft</p></form><div contenteditable>PRIVATE message</div>';
      window.fixture.slow = 'Slow sentence';
    });
    await page.addScriptTag({ url: origin + '/reader.js' });
    const selectText = (selector) =>
      page.evaluate((selector) => {
        const selection = window.getSelection();
        selection.selectAllChildren(document.querySelector(selector));
        return window.fixture.send({ hj: 'selection' });
      }, selector);
    const card = page.locator('[data-hangjian-selection]');
    await selectText('main > p');
    await card.getByText('海岸').waitFor();
    assert.equal(await page.evaluate(() => window.fixture.calls.length), 0);
    await selectText('#slow');
    await page.waitForFunction(() => !!window.fixture.resume);
    await selectText('#fast');
    await card.getByText('译文 swift response').waitFor();
    await page.evaluate(() => window.fixture.resume());
    assert.equal(await card.locator('p').textContent(), '译文 swift response');
    await page.evaluate(() => {
      Object.defineProperty(window.navigator, 'clipboard', {
        value: {
          writeText: async (text) => {
            window.fixture.clip = text;
          },
        },
      });
    });
    await card.getByText('复制译文').click();
    assert.equal(await page.evaluate(() => window.fixture.clip), '译文 swift response');
    await selectText('#fast');
    await card.getByText('译文 swift response').waitFor();
    assert.equal(await page.evaluate(() => window.fixture.calls.length), 2);
    assert.equal((await page.evaluate(() => window.fixture.send({ hj: 'status' }))).mode, 'off');
    assert.equal(await page.locator('[data-hangjian-zh]').count(), 0);
    if (process.env.HJ_CAPTURE) await page.screenshot({ path: process.env.HJ_CAPTURE + '/selection.png' });
    await page.keyboard.press('Escape');
    await card.waitFor({ state: 'detached' });
    await page.setViewportSize({ width: 320, height: 520 });
    await page.evaluate(() => {
      const p = document.createElement('p');
      p.id = 'long';
      p.textContent = 'coastal path '.repeat(60);
      document.querySelector('main').prepend(p);
    });
    await selectText('#long');
    await card.getByText('复制译文').waitFor();
    const bounds = await card.boundingBox();
    assert(
      bounds.x >= 0 && bounds.x + bounds.width <= 320 && bounds.y >= 0 && bounds.y + bounds.height <= 520,
    );
    await page.mouse.click(2, 2);
    await card.waitFor({ state: 'detached' });
    await page.setViewportSize({ width: 1000, height: 730 });
    for (const selector of ['form p', '[contenteditable]']) {
      await selectText(selector);
      assert.equal(await card.count(), 0);
    }
    assert.equal(await page.evaluate(() => window.fixture.calls.length), 3);
    console.log('Checking local sentence context and cached toggles');
    await page.evaluate(() => {
      const p = document.createElement('p');
      p.textContent = 'Before that. We finally got home at noon. Do not include this.';
      document.querySelector('main').prepend(p);
      document.activeElement.blur();
      p.scrollIntoView();
      const offset = p.textContent.indexOf('home');
      window.getSelection().setBaseAndExtent(p.firstChild, offset, p.firstChild, offset + 4);
      return window.fixture.send({ hj: 'selection' });
    });
    await card.getByText('译文 home', { exact: true }).waitFor();
    await card.getByText('看整句').click();
    await card.getByText('译文 We finally got home at noon.', { exact: true }).waitFor();
    if (process.env.HJ_CAPTURE) await page.screenshot({ path: process.env.HJ_CAPTURE + '/context.png' });
    await card.getByText('返回选词').click();
    await card.getByText('译文 home', { exact: true }).waitFor();
    assert.deepEqual(await page.evaluate(() => window.fixture.calls.slice(3)), [
      'home',
      'We finally got home at noon.',
    ]);
    await page.keyboard.press('Escape');
    console.log('Checking streaming updates and transient failures');
    async function streaming(bundle) {
      await page.goto(origin + '/article');
      await page.addScriptTag({ path: bundle });
      await page.evaluate(() => window.fixture.send({ hj: 'local' }));
      await page.waitForSelector('[data-hangjian-zh]');
      await page.evaluate(async () => {
        const text = document.querySelector('main p').firstChild;
        for (let i = 0; i < 20; i++) {
          text.data = 'Streaming response ' + i;
          await new Promise((r) => setTimeout(r, 30));
        }
      });
      await page.locator('[data-hangjian-zh]').filter({ hasText: 'Streaming response 19' }).waitFor();
      return page.evaluate(() => window.fixture.calls.filter((t) => t.startsWith('Streaming')).length);
    }
    if (process.env.HJ_BASELINE)
      console.log('Baseline stream calls', await streaming(process.env.HJ_BASELINE));
    const streamCalls = await streaming(path.join(root, 'reader.js'));
    console.log('Stream calls for 20 edits', streamCalls);
    assert(streamCalls <= 2);
    await page.evaluate(() => {
      window.fixture.failOnce = 'Recover from an error';
      document.querySelector('main p').firstChild.data = window.fixture.failOnce;
    });
    await page.locator('[data-hangjian-zh]').filter({ hasText: 'Recover from an error' }).waitFor();
    assert.equal(
      await page.evaluate(() => window.fixture.calls.filter((t) => t === 'Recover from an error').length),
      2,
    );
    await page.evaluate(() => window.fixture.send({ hj: 'stop' }));
    console.log('Checking repository settings and input isolation');
    await page.goto('https://github.com/example/reader/settings');
    await page.addScriptTag({ path: path.join(root, 'reader.js') });
    const settings = page.locator('main');
    const baseline = await settings.innerHTML();
    const originalHelp = await page
      .locator('p.note')
      .first()
      .evaluate((p) => p.firstChild.data);
    await page.locator('#repo').fill('PRIVATE edited repository');
    await page.evaluate(() => window.fixture.send({ hj: 'local' }));
    await page.waitForSelector('#article [data-hangjian-zh]');
    const ui = ' [data-hangjian-zh=ui]';
    await page.waitForFunction(() => document.querySelectorAll('form [data-hangjian-zh=ui]').length === 8);
    const controls = await page
      .locator('form label,form button,form h2,form p')
      .evaluateAll((els) => els.map((e) => e.querySelectorAll(':scope > [data-hangjian-zh=ui]').length));
    assert.deepEqual(controls, Array(8).fill(1));
    assert.equal(await page.locator('nav [data-hangjian-zh], p.note a [data-hangjian-zh]').count(), 0);
    assert.equal(await page.locator('strong [data-hangjian-zh]').count(), 1);
    assert.equal(await page.locator('label[for=repo]' + ui).textContent(), '仓库名称');
    await page.locator('label[for=opt]').click();
    assert(await page.isChecked('#opt'));
    assert.equal(await page.inputValue('#repo'), 'PRIVATE edited repository');
    assert(
      !(await page.evaluate(() => window.fixture.calls.some((s) => /PRIVATE|^example$|^reader$/.test(s)))),
    );
    if (process.env.HJ_CAPTURE)
      await page.screenshot({
        path: process.env.HJ_CAPTURE + '/settings.png',
        fullPage: true,
        caret: 'initial',
      });
    await page.evaluate(() => {
      document.querySelector('p.note').firstChild.data = 'Updated help for the new setting. ';
    });
    await page
      .locator('p.note' + ui)
      .filter({ hasText: 'Updated help' })
      .waitFor();
    await page.evaluate(() => {
      document.querySelector('p.note a').firstChild.data = 'Updated link';
      const form = document.createElement('form');
      form.id = 'additional';
      form.innerHTML = `<p>Close linked issues after merging.</p>
        <div class="Box"><div class="form-checkbox"><label>Auto-close issues</label><span class="Label">Preview</span></div></div>
        <details><summary><span>Default message</span></summary></details>
        <details><summary>PRIVATE selection</summary></details>`;
      document.querySelector('main').prepend(form);
    });
    await page
      .locator('p.note' + ui)
      .filter({ hasText: 'Updated link' })
      .waitFor();
    await page.waitForFunction(
      () => document.querySelectorAll('#additional [data-hangjian-zh]').length === 4,
    );
    assert.equal(await page.locator('#additional summary' + ui).textContent(), '默认提交信息');
    assert.equal(await page.locator('#additional .Label' + ui).textContent(), '预览');
    assert(!(await page.evaluate(() => window.fixture.calls.some((s) => s.includes('PRIVATE')))));
    await page.evaluate(() => {
      document.getElementById('additional').remove();
      document.querySelector('p.note a').firstChild.data = 'Learn more';
    });
    await page.setViewportSize({ width: 360, height: 720 });
    await page.waitForSelector('label[for=repo]' + ui);
    assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    await page.evaluate((original) => {
      document.querySelector('p.note').firstChild.data = original;
    }, originalHelp);
    await page.evaluate(() => window.fixture.send({ hj: 'stop' }));
    assert.equal(await settings.innerHTML(), baseline);
    assert(await page.isChecked('#opt'));
    assert.equal(await page.inputValue('#repo'), 'PRIVATE edited repository');
    await page.setViewportSize({ width: 1000, height: 730 });
    console.log('Checking recycled sidebar rows');
    await page.goto(origin + '/article');
    const nav = page.locator('nav');
    const titles = ['Patterns', 'Components', 'Inputs', 'Technologies', 'Camera Control'];
    const translations = ['模式', '组件', '输入', '技术', '相机控制'];
    await page.evaluate(
      ({ titles, translations }) => {
        window.fixture.database.hjTerms = titles.map((s, i) => s + ' => ' + translations[i]).join('\n');
        const sidebar = document.createElement('nav');
        sidebar.style.cssText = 'font:14px/20px monospace; width:clamp(16ch, 100vw - 900px, 32ch)';
        for (const title of titles) {
          const row = document.createElement('div');
          row.className = 'vue-recycle-scroller__item-view';
          row.innerHTML = '<a href="#" style="display:block"><p style="margin:0"></p></a>';
          row.querySelector('p').textContent = title;
          sidebar.append(row);
        }
        document.body.prepend(sidebar);
        const height = sidebar.offsetHeight;
        window.fixture.heights = [height];
        new window.ResizeObserver(() => {
          if (sidebar.offsetHeight !== height) window.fixture.heights.push(sidebar.offsetHeight);
        }).observe(sidebar);
      },
      { titles, translations },
    );
    const navBefore = await nav.innerHTML();
    const inlineLabels = nav.locator('a' + ui);
    await page.addScriptTag({ url: origin + '/reader.js' });
    await page.evaluate(() => window.fixture.send({ hj: 'local' }));
    await page.waitForSelector('nav a[title*="相机控制"]');
    assert.deepEqual(await inlineLabels.allTextContents(), translations.slice(0, 4));
    // Reuse the same links and text nodes, just as a virtual list does while scrolling.
    const swap = () =>
      nav.evaluate(async (sidebar) => {
        const first = sidebar.querySelector('p').firstChild;
        const last = sidebar.querySelector('div:last-child p').firstChild;
        [first.data, last.data] = [last.data, first.data];
        // Let mutation observers run, before the next animation frame.
        await Promise.resolve();
        return !!sidebar.querySelector('a[title],div:first-child span,div:last-child span');
      });
    assert.equal(await swap(), false);
    await page.waitForSelector('nav div:first-child a[title*="相机控制"]');
    assert.deepEqual(await inlineLabels.allTextContents(), ['组件', '输入', '技术', '模式']);
    assert.equal(await nav.locator('[title]').count(), 1);
    assert.equal(await swap(), false);
    await page.waitForSelector('nav div:last-child a[title*="相机控制"]');
    await page.setViewportSize({ width: 1200, height: 730 });
    await inlineLabels.last().filter({ hasText: '相机控制' }).waitFor();
    assert.deepEqual(await inlineLabels.allTextContents(), translations);
    await page.setViewportSize({ width: 1000, height: 730 });
    await page.waitForSelector('nav div:last-child a[title*="相机控制"]');
    assert.equal(await page.evaluate(() => window.fixture.heights.length), 1);
    assert.deepEqual(await inlineLabels.allTextContents(), translations.slice(0, 4));
    await page.evaluate(() => window.fixture.send({ hj: 'stop' }));
    assert.equal(await nav.innerHTML(), navBefore);
    console.log('Checking player');
    await page.goto(origin + '/player');
    await page.addScriptTag({ url: origin + '/video.js' });
    await page.evaluate(() => window.fixture.send({ videoAction: 'local' }));
    await page.waitForSelector('video[data-hj-cues]');
    await page.evaluate(() => {
      const v = document.querySelector('video'),
        track = v.textTracks[0];
      Object.defineProperty(v, 'currentTime', { value: 0, writable: true });
      Object.defineProperty(v, 'seekable', { value: { length: 1, start: () => 0, end: () => 3605 } });
      track.addCue(new VTTCue(3601, 3604, 'Another test line.'));
      v.dispatchEvent(new Event('timeupdate'));
    });
    await page.evaluate(() => window.fixture.send({ videoAction: 'transcript' }));
    const panel = page.locator('[data-hj-video="transcript"]');
    await panel.locator('button[aria-current=true]').waitFor();
    await panel.getByText('Another test line.', { exact: true }).click();
    assert.equal(await page.evaluate(() => document.querySelector('video').currentTime), 3601);
    await panel.locator('button[aria-current=true]').filter({ hasText: 'Another test' }).waitFor();
    await panel.getByText('单句循环').click();
    await panel.getByText('退出循环').waitFor();
    await page.evaluate(() => {
      const v = document.querySelector('video');
      v.currentTime = 3603.995;
      v.dispatchEvent(new Event('timeupdate'));
    });
    assert.equal(await page.evaluate(() => document.querySelector('video').currentTime), 3601);
    await panel.locator('time').first().click();
    await panel.getByText('单句循环').waitFor();
    await panel.locator('input').fill('nonexistent');
    await panel.getByText('没有匹配的字幕').waitFor();
    await panel.locator('input').press('Escape');
    assert.equal(await panel.locator('input').inputValue(), '');
    assert.equal(await panel.locator('time').count(), 2);
    await panel.locator('input').evaluate((input) => {
      input.value = 'unfinished';
      input.dispatchEvent(new window.InputEvent('input', { isComposing: true }));
      document.querySelector('video').dispatchEvent(new Event('timeupdate'));
    });
    assert.equal(await panel.locator('time').count(), 2);
    await panel.locator('input').dispatchEvent('compositionend');
    await panel.getByText('没有匹配的字幕').waitFor();
    await panel.locator('input').fill('river');
    await panel.locator('time').waitFor();
    const download = page.waitForEvent('download');
    await panel.getByText('下载 SRT').click();
    const file = await download;
    assert.match(
      require('node:fs').readFileSync(await file.path(), 'utf8'),
      /00:00:00,000 --> .*\n.*river/,
    );
    if (process.env.HJ_CAPTURE) await page.screenshot({ path: process.env.HJ_CAPTURE + '/transcript.png' });
    const edge = await panel.locator('aside').boundingBox();
    const layer = await page.locator('[data-hj-video=""]').boundingBox();
    assert(layer.x + layer.width <= edge.x, 'captions must stay clear of the transcript');
    await panel.getByText('关闭').click();
    await page.evaluate(() => {
      const v = document.querySelector('video');
      delete v.currentTime;
      delete v.seekable;
      const t = v.textTracks[0];
      t.removeCue(t.cues[1]);
    });
    await page.click('#next');
    await page.waitForFunction(() =>
      document.querySelector('video').textTracks[0].activeCues[0]?.text.includes('bridge'),
    );
    await page.evaluate(() => window.fixture.send({ videoAction: 'toggle' }));
    assert.equal(await page.locator('[data-hj-video],[data-hj-cues]').count(), 0);
    assert.equal(await page.evaluate(() => document.querySelector('video').textTracks[0].mode), 'hidden');
    console.log('Checking X home feed, overlay, track loading and post changes');
    await page.goto(origin + '/popup.html#x');
    await page.locator('#videoSection.featured').waitFor();
    assert.equal(await page.textContent('#videoToggle'), '翻译当前视频');
    assert.equal(await page.locator('#pin').isVisible(), true);
    await page.goto(origin + '/popup.html?scene=speech#x-speech');
    await page.locator('#listenJa').waitFor();
    assert.equal(await page.textContent('#videoTitle'), '视频听译');
    assert.match(await page.textContent('#videoDetail'), /音频留在本机/);
    assert.equal(await page.textContent('#videoToggle'), '英语听译');
    assert.equal(await page.textContent('#videoPrivacy'), '');
    await page.click('#videoToggle');
    await page.getByText('关闭本机听译').waitFor();
    await page.click('#previewLine');
    await page.getByText('A calm morning.', { exact: true }).waitFor();
    assert.match(await page.textContent('#reviewState'), /仅将上方原文发送给 OpenAI/);
    if (process.env.HJ_CAPTURE)
      await page.locator('body').screenshot({ path: process.env.HJ_CAPTURE + '/review.png' });
    await page.click('#sendReview');
    await page.getByText('精译 · 清晨很安静。').waitFor();
    await page.click('#closeReview');
    await page.locator('#reviewBox').waitFor({ state: 'hidden' });
    await page.goto('https://x.com/home');
    await page.evaluate(() => {
      const v = document.querySelector('video');
      const hidden = v.closest('article').cloneNode(true);
      hidden.style.cssText = 'position:absolute;top:-1700px';
      document.querySelector('main').prepend(hidden);
      window.fixture.video = v;
      Object.defineProperty(v, 'paused', { value: false, configurable: true });
      Object.defineProperty(v, 'readyState', { value: 4 });
      window.fixture.capture = 0;
      v.captureStream = () => {
        window.fixture.capture++;
        const audio = {
          kind: 'audio',
          readyState: 'live',
          stop() {
            this.readyState = 'ended';
          },
        };
        window.fixture.audio = audio;
        return { getTracks: () => [audio], getAudioTracks: () => [audio] };
      };
      class Recognition {
        static async available(opts) {
          return opts.processLocally ? 'available' : 'unavailable';
        }
        get processLocally() {
          return this.local;
        }
        set processLocally(value) {
          this.local = value;
        }
        start(track) {
          if (!this.local || track !== window.fixture.audio) throw Error('unexpected audio source');
          window.fixture.speech = this;
          this.onresult({ results: [{ 0: { transcript: 'A calm morning.' }, isFinal: true }] });
        }
        abort() {
          window.fixture.aborted = true;
        }
      }
      Object.defineProperty(window, 'SpeechRecognition', { value: Recognition });
    });
    await page.addScriptTag({ path: path.join(root, 'video.js') });
    const videoMessage = (videoAction) =>
      page.evaluate((videoAction) => window.fixture.send({ videoAction }), videoAction);
    const xButton = page.locator('button[data-hj-video]');
    await xButton.waitFor();
    assert.equal(await xButton.count(), 1);
    assert.equal((await videoMessage('status')).available, true);
    await xButton.click();
    const overlay = page.locator('div[data-hj-video=""]');
    await overlay.getByText('英语听译', { exact: true }).waitFor();
    assert.equal(await page.evaluate(() => window.fixture.capture), 0);
    await overlay.getByText('英语听译', { exact: true }).click();
    await overlay.getByText('译文 A calm morning.', { exact: true }).waitFor();
    assert.equal((await videoMessage('refine')).engine, 'chrome');
    const preview = (await videoMessage('previewLine')).review;
    assert.equal(preview.text, 'A calm morning.');
    assert.equal((await videoMessage('reviewLine')).review.pending, undefined);
    assert.equal((await videoMessage('cancelReview')).review, null);
    await xButton.click();
    assert.deepEqual(await page.evaluate(() => [window.fixture.aborted, window.fixture.audio.readyState]), [
      true,
      'ended',
    ]);
    await xButton.click();
    await page.evaluate(() => {
      const v = window.fixture.video;
      const t = v.addTextTrack('subtitles', 'English', 'en');
      t.mode = 'hidden';
      const meta = '<X-word-ms ms=' + '1,2,3,'.repeat(120) + '0 index=1 character_ranges=0-5>';
      t.addCue(new VTTCue(0, 6, meta + 'Learn JavaScript today.</X-word-ms>'));
      t.addCue(new VTTCue(7, 9, meta + 'One more example.</X-word-ms>'));
    });
    await overlay.getByText('译文 Learn JavaScript today.', { exact: true }).waitFor();
    await page.waitForFunction(() => window.fixture.calls.includes('One more example.'));
    assert(
      !(await page.evaluate(() =>
        window.fixture.calls.some((t) => /word-ms|character_ranges|ms=/i.test(t)),
      )),
    );
    await videoMessage('transcript');
    await panel.getByText('Learn JavaScript today.', { exact: true }).waitFor();
    assert(!/word-ms|character_ranges/i.test(await panel.locator('aside').innerText()));
    await page.evaluate(() => {
      const v = window.fixture.video;
      v.closest('article').remove();
      const article = document.querySelector('article');
      article.style.cssText = '';
      const cc = document.createElement('button');
      cc.setAttribute('aria-label', 'Closed captions');
      cc.setAttribute('aria-pressed', 'false');
      cc.onclick = () => {
        cc.setAttribute('aria-pressed', String(cc.getAttribute('aria-pressed') !== 'true'));
        const caption = document.createElement('div');
        caption.dataset.testid = 'videoPlayerCaptions';
        caption.textContent = 'A new story.';
        if (cc.getAttribute('aria-pressed') === 'true') cc.parentElement.append(caption);
      };
      article.querySelector('[data-testid=videoPlayer]').append(cc);
    });
    assert.equal((await videoMessage('status')).on, false);
    assert.equal(await panel.count(), 0);
    await xButton.click();
    await overlay.getByText('译文 A new story.', { exact: true }).waitFor();
    await xButton.click();
    assert.equal(
      await page.locator('[aria-label="Closed captions"]').getAttribute('aria-pressed'),
      'false',
    );
    await page.evaluate(() => document.querySelector('article').remove());
    assert.equal((await videoMessage('status')).available, false);
    assert.equal(await xButton.count(), 0);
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
