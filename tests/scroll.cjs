// Simulated viewport. Count paragraph layout reads, not browser milliseconds.
const { parseHTML } = require('linkedom'),
  vm = require('node:vm'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const file = process.argv[2] || './dist/extension/reader.js';
const { window, document } = parseHTML(
  '<html lang="en"><body><main>' +
    Array.from(
      { length: 1000 },
      (_, i) => '<p data-n="' + i + '">Sample English article text ' + i + '</p>',
    ).join('') +
    '</main></body></html>',
);
let reads = 0,
  calls = 0,
  listener,
  mutate;
window.Element.prototype.getClientRects = () => [1];
window.Element.prototype.getBoundingClientRect = function () {
  reads++;
  const top = Number(this.dataset.n) * 100;
  return { top, bottom: top + 100, right: 520, width: 420, height: 50 };
};
window.Element.prototype.checkVisibility = () => true;
class IO {
  constructor(fn) {
    this.fn = fn;
  }
  observe(el) {
    if (Number(el.dataset.n) < 10) queueMicrotask(() => this.fn([{ target: el, isIntersecting: true }]));
  }
  disconnect() {}
  unobserve() {}
}
class MO {
  constructor(fn) {
    mutate = fn;
  }
  observe() {}
  disconnect() {}
}
const chrome = {
  storage: { local: { get: async () => ({}) } },
  runtime: {
    id: 'test',
    onMessage: {
      addListener(f) {
        listener = f;
      },
    },
    sendMessage: async () => {},
  },
};
const Translator = {
  availability: async () => 'available',
  create: async () => ({
    translate: async (t) => {
      calls++;
      return '翻译' + t;
    },
    destroy() {},
  }),
};
const context = {
  chrome,
  window: { isSecureContext: true, innerHeight: 600 },
  document,
  location: { hostname: 'example.org' },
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
vm.runInNewContext(fs.readFileSync(file, 'utf8'), context);
function msg(hj) {
  let s;
  listener({ hj }, { id: 'test' }, (v) => {
    s = v;
  });
  return s;
}
const tick = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  msg('local');
  await tick(550);
  assert.equal(calls, 10);
  const initial = reads;
  const p = document.createElement('p');
  p.dataset.n = 2;
  p.textContent = 'Some newly loaded text';
  document.querySelector('main').append(p);
  mutate([{ type: 'childList', target: p.parentElement, addedNodes: [p], removedNodes: [] }]);
  await tick(920);
  const extra = reads - initial;
  console.log({
    file,
    initialLayoutReads: initial,
    incrementalLayoutReads: extra,
    calls,
    translated: msg('status').count,
  });
  assert.equal(calls, 11);
  assert.equal(msg('status').count, 11);
  if (!process.argv[2]) {
    assert(initial <= 12);
    assert(extra <= 2);
  }
  msg('stop');
  assert.equal(document.querySelectorAll('[data-hangjian-zh]').length, 0);
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
