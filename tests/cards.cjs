// Simulated row layout. The production script only changes its own translation spans.
const fs = require('node:fs'),
  vm = require('node:vm'),
  assert = require('node:assert/strict');
const { parseHTML } = require('linkedom');
const columns = ['Institute', 'Alignment', 'Responsible Scaling Policy', 'Policy', 'News', 'Company'];
const { window, document } = parseHTML(`<html lang="en"><body><main>
<h2><div aria-hidden="true"><span>Learn more</span></div><span class="sr-only">Learn more</span></h2>
<ul>${columns
  .map(
    (text, i) => `<li><article data-index="${i}"><header><button aria-label="Options"><svg></svg></button>
<p><a href="/tag/${i}">${text}</a></p></header><a href="/item/${i}"><div><img></div></a></article></li>`,
  )
  .join('')}</ul>
</main></body></html>`);
const before = document.body.innerHTML,
  proto = window.Element.prototype,
  events = [];
let listen,
  mode = 'small';
proto.getClientRects = () => [1];
proto.checkVisibility = () => true;
proto.getBoundingClientRect = function () {
  const card = this.closest('article'),
    id = Number(card?.dataset.index || 0);
  const label = card?.querySelector('header p [data-hangjian-zh]');
  const stacked = label?.style.display === 'block';
  const row = id < 4 ? 0 : 500;
  const shift = stacked
    ? 20 + (mode === 'narrow' && id === 2 ? 20 : 0) + (parseFloat(label.style.paddingBlockEnd) || 0)
    : label && id === 2 && mode !== 'wide'
      ? 24
      : 0;
  const top = row + (this.localName === 'img' ? 36 + shift : 0);
  return { top, bottom: top + 25, right: 310, width: 300, height: 25 };
};
class IO {
  constructor(fn) {
    this.fn = fn;
  }
  observe(target) {
    queueMicrotask(() => this.fn([{ target, isIntersecting: true }]));
  }
  disconnect() {}
  unobserve() {}
}
class MO {
  observe() {}
  disconnect() {}
}
const chrome = {
  storage: { local: { get: async () => ({}) } },
  runtime: {
    id: 'test',
    sendMessage: async () => {},
    onMessage: {
      addListener(f) {
        listen = f;
      },
    },
  },
};
const context = {
  chrome,
  document,
  window: { isSecureContext: true, innerHeight: 800 },
  location: { hostname: 'www.anthropic.com' },
  NodeFilter: { SHOW_TEXT: 4 },
  IntersectionObserver: IO,
  MutationObserver: MO,
  AbortController,
  addEventListener(n, f) {
    if (n === 'resize') events.push(f);
  },
  getComputedStyle() {
    return { display: 'block' };
  },
  Translator: {
    availability: async () => 'available',
    create: async () => ({ translate: async (t) => '模拟' + t, destroy() {} }),
  },
  setTimeout,
  clearTimeout,
  console,
};
vm.runInNewContext(fs.readFileSync('./dist/extension/reader.js', 'utf8'), context);
function message(hj) {
  listen({ hj }, { id: 'test' }, () => {});
}
const tick = () => new Promise((r) => setTimeout(r, 90));
const images = () => [...document.querySelectorAll('img')].map((img) => img.getBoundingClientRect().top);
const resize = async (next) => {
  mode = next;
  events.forEach((f) => f());
  await tick();
};
(async () => {
  message('local');
  await tick();
  assert.deepEqual(images(), [56, 56, 56, 56, 536, 536]);
  assert.equal(document.querySelector('h2 div [data-hangjian-zh]').textContent, '了解更多');
  assert.equal(document.querySelector('.sr-only').textContent, 'Learn more');
  assert.equal(
    document.querySelector('[data-index="2"] p [data-hangjian-zh]').textContent,
    '负责任的扩展政策',
  );
  await resize('narrow');
  assert.deepEqual(images(), [76, 76, 76, 76, 536, 536]);
  await resize('wide');
  assert.deepEqual(images(), [36, 36, 36, 36, 536, 536]);
  await resize('small');
  assert.deepEqual(images(), [56, 56, 56, 56, 536, 536]);
  message('stop');
  await tick();
  assert.equal(before, document.body.innerHTML);
  console.log(
    'PASS: image alignment, independent rows, narrow and wide layouts, animated title and exact restore',
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
