// Run with linkedom 0.18.12. All translation and extension APIs in this test are local doubles.
const { parseHTML } = require('linkedom'),
  vm = require('node:vm'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const { window, document } = parseHTML(`<html lang="en"><head></head><body>
<nav>Home page</nav><main><h1><span>The hillside library</span> <span>has a reading room above the trees.</span></h1>
<div><p>One long English sentence with a <a href="/ref">link to a reference</a> that stays clickable.</p></div>
<h3><a href="/test">Read the report</a></h3>
<dt><span>Model Details</span></dt><button>Learn more</button>
<form><p>Do not include form entries</p><input value="HIDDEN"/></form>
<textarea>Private stuff</textarea><p contenteditable>Private draft</p><p hidden>Secret value</p>
<pre>Never translate this code</pre><p>已经有中文了</p></main><footer>Learn about this business</footer></body></html>`);
const orig = document.querySelector('main').innerHTML;
window.Element.prototype.getClientRects = () => [1];
window.Element.prototype.getBoundingClientRect = () => ({ width: 420, height: 20, right: 520 });
window.Element.prototype.checkVisibility = () => true;
let listen,
  mutate,
  calls = [],
  sent = [],
  pairs = [];
class IO {
  constructor(run) {
    this.run = run;
  }
  observe(target) {
    queueMicrotask(() => this.run([{ isIntersecting: true, target }]));
  }
  unobserve() {}
  disconnect() {}
}
class MO {
  constructor(cb) {
    mutate = cb;
  }
  observe() {}
  disconnect() {}
}
const chrome = {
  storage: { local: { get: async () => ({ quiet: false }) } },
  runtime: {
    id: 'test',
    onMessage: {
      addListener(f) {
        listen = f;
      },
    },
    sendMessage: async () => {},
    connect() {
      let reply;
      return {
        onMessage: {
          addListener(f) {
            reply = f;
          },
        },
        onDisconnect: { addListener() {} },
        disconnect() {},
        postMessage({ texts }) {
          sent.push(...texts);
          queueMicrotask(() => reply({ translations: texts.map((t) => '<i>中文</i>' + t) }));
        },
      };
    },
  },
};
const translator = {
  translate: async (t) => {
    calls.push(t);
    return '中文 ' + t;
  },
  destroy() {},
};
const Translator = {
  availability: async () => 'available',
  create: async (p) => {
    pairs.push(p.sourceLanguage);
    return translator;
  },
};
const context = {
  chrome,
  window: { isSecureContext: true },
  location: { hostname: 'www.anthropic.com' },
  document,
  NodeFilter: { SHOW_TEXT: 4 },
  Translator,
  AbortController,
  MutationObserver: MO,
  IntersectionObserver: IO,
  addEventListener() {},
  getComputedStyle() {
    return { display: 'block' };
  },
  setTimeout,
  clearTimeout,
  console,
};
vm.runInNewContext(fs.readFileSync('./dist/extension/reader.js', 'utf8'), context);
function msg(hj) {
  let s;
  listen({ hj }, { id: 'test' }, (v) => {
    s = v;
  });
  return s;
}
const tick = (ms) => new Promise((r) => setTimeout(r, ms));
const count = () => document.querySelectorAll('[data-hangjian-zh]').length;
(async () => {
  msg('local');
  await tick(50);
  assert.equal(count(), 5, JSON.stringify([msg('status'), calls]));
  assert.equal(sent.length, 0);
  assert.equal(document.querySelectorAll('h1 [data-hangjian-zh="block"]').length, 1);
  assert.equal(document.querySelectorAll('h3 a [data-hangjian-zh="inline"]').length, 1);
  assert.equal(document.querySelector('a').getAttribute('href'), '/ref');
  const p = document.createElement('p');
  p.textContent = 'Dynamically loaded text';
  document.querySelector('main').append(p);
  const fire = () =>
    mutate([
      { type: 'childList', target: document.querySelector('main'), addedNodes: [p], removedNodes: [] },
    ]);
  fire();
  await tick(720);
  assert.equal(count(), 6, JSON.stringify(calls));
  fire();
  await tick(720);
  assert.equal(count(), 6);
  assert.equal(calls.length, 4);
  assert.match(document.querySelector('dt').textContent, /模型详情/);
  assert.equal(document.querySelectorAll('h1 [data-hangjian-zh]').length, 1);
  p.remove();
  msg('stop');
  assert.equal(count(), 0);
  assert.equal(document.querySelector('main').innerHTML, orig);
  msg('local');
  await tick(35);
  const before = document.querySelector('h1 [data-hangjian-zh]');
  msg('codex');
  assert.equal(count(), 5);
  await tick(25);
  assert.equal(before, document.querySelector('h1 [data-hangjian-zh]'));
  assert.equal(msg('status').refined, 5);
  assert.equal(msg('status').local, 0);
  assert.equal(count(), 5);
  assert.equal(sent.length, 5);
  assert(!sent.some((t) => /hidden|secret|private|never|form entries/i.test(t)));
  assert.equal(document.querySelectorAll('i').length, 0);
  msg('stop');
  assert.equal(document.querySelector('main').innerHTML, orig);
  const jp = document.createElement('p');
  jp.textContent = 'デザインについての短い記事です。';
  document.querySelector('main').append(jp);
  msg('local');
  await tick(40);
  assert(pairs.includes('ja'));
  assert(jp.querySelector('[data-hangjian-zh]'));
  assert.equal(sent.length, 5);
  msg('stop');
  jp.remove();
  msg('local');
  msg('stop');
  await tick(10);
  assert.equal(count(), 0);
  document.documentElement.classList.add('translated-ltr');
  assert.match(msg('status').notice, /Chrome/);
  console.log(
    'PASS: local, cloud, nested headings, incremental rendering, deduplication, privacy filters, text-only output, stop, original markup and browser translation detection',
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
