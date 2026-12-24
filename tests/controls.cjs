// No live model or network access. Simulate the site header, portal and reused UI nodes.
const { parseHTML } = require('linkedom'),
  vm = require('node:vm'),
  fs = require('node:fs'),
  assert = require('node:assert/strict');
const { window, document } = parseHTML(`<html lang="en"><body>
<header><nav><a href="/news">News</a>
<button aria-haspopup="menu" aria-expanded="false">Research<span><svg><title>Chevron</title></svg></span></button>
<button>Policy</button><button>Commitments</button><button>Company</button><button>Try Claude</button>
<a aria-label="Anthropic"><svg></svg></a><a aria-label="Search" title="Find"><svg></svg></a>
<button id="icon" aria-label="Open menu"><svg></svg></button></nav></header>
<main><h3><a href="/model">Introducing Claude Sonnet 0.1</a></h3>
<h3>Introducing Fable 0.2 and Mythos 0.3</h3><p>The original text stays readable.</p>
<div role="tablist"><button role="tab"><span>Overview</span><span aria-hidden="true">9</span></button></div>
<div role="toolbar"><button id="narrow">Settings</button></div>
<ol class="breadcrumb"><li><a>Home</a></li></ol><div aria-label="Pagination"><a>Next</a></div>
<details><summary>Details</summary><p>More details about the project.</p></details>
<form><button role="tab">Ignored form</button></form>
<div contenteditable><div role="menuitem">Private draft</div></div>
<div role="navigation" translate="no"><a>Skipped</a></div></main>
<aside><a>Unlisted topic</a></aside><footer><h3><button aria-expanded="false">Help and security</button></h3></footer>
<div hidden role="dialog"><button>Close</button></div>
</body></html>`);
const find = (s) => document.querySelector(s),
  ui = '[data-hangjian-zh=ui]';
const first = document.body.innerHTML,
  calls = [],
  sent = [],
  observers = [];
let listen, resize;
window.Element.prototype.getClientRects = () => [1];
window.Element.prototype.getBoundingClientRect = () => ({ width: 200, height: 20, right: 200 });
window.Element.prototype.checkVisibility = () => true;
Object.defineProperties(find('#narrow'), {
  clientWidth: { value: 50 },
  scrollWidth: {
    get() {
      return this.querySelector(ui) ? 90 : 50;
    },
  },
});
for (const el of document.querySelectorAll('nav button,nav a')) {
  Object.defineProperties(el, { clientHeight: { value: 26 }, scrollHeight: { value: 31 } });
}
class IO {
  constructor(fn) {
    this.fn = fn;
  }
  observe(target) {
    queueMicrotask(() => this.fn([{ target, isIntersecting: true }]));
  }
  unobserve() {}
  disconnect() {}
}
class MO {
  constructor(fn) {
    this.fn = fn;
  }
  observe() {
    observers.push(this);
  }
  disconnect() {
    observers.splice(observers.indexOf(this), 1);
  }
}
const emit = (target, type = 'childList', addedNodes = [], removedNodes = []) => {
  for (const o of observers) o.fn([{ target, type, addedNodes, removedNodes }]);
};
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
          queueMicrotask(() => reply({ translations: texts.map((t) => '精译 ' + t) }));
        },
      };
    },
  },
};
const Translator = {
  availability: async () => 'available',
  create: async () => ({
    translate: async (t) => {
      calls.push(t);
      return '本地 ' + t.replace('Claude', '克劳德');
    },
    destroy() {},
  }),
};
const context = {
  chrome,
  window: { isSecureContext: true },
  document,
  location: { hostname: 'www.anthropic.com' },
  NodeFilter: { SHOW_TEXT: 4 },
  Translator,
  AbortController,
  MutationObserver: MO,
  IntersectionObserver: IO,
  addEventListener(k, f) {
    if (k === 'resize') resize = f;
  },
  getComputedStyle() {
    return { display: 'flex', columnGap: '4px' };
  },
  setTimeout,
  clearTimeout,
  console,
};
vm.runInNewContext(fs.readFileSync('./dist/extension/reader.js', 'utf8'), context);
const msg = (hj) => listen({ hj }, { id: 'test' }, () => {});
const tick = () => new Promise((r) => setTimeout(r, 65));
const texts = (s) => Array.from(document.querySelectorAll(s + ' ' + ui), (n) => n.textContent);
(async () => {
  const nav = find('nav'),
    research = find('nav button'),
    icon = find('#icon'),
    search = find('[aria-label=Search]');
  let clicks = 0;
  research.addEventListener('click', () => clicks++);
  msg('local');
  await tick();
  const expectNav = ['新闻', '研究', '政策', '承诺', '公司', '体验 Claude'];
  assert.deepEqual(texts('nav'), expectNav);
  const overlay = document.createElement('div');
  overlay.setAttribute('aria-hidden', 'true');
  overlay.innerHTML =
    '<header><nav aria-label="Main"><a tabindex="-1">News</a><button tabindex="-1">Research</button><a tabindex="-1">Unlisted hidden link</a><button>Policy</button></nav></header>';
  document.body.append(overlay);
  emit(document.body, 'childList', [overlay]);
  await tick();
  assert.deepEqual(texts('[aria-hidden=true] nav'), ['新闻', '研究']);
  assert(!calls.some((t) => t.includes('Unlisted hidden')));
  overlay.remove();
  emit(document.body, 'childList', [], [overlay]);
  assert.equal(research.lastElementChild.firstElementChild.localName, 'svg');
  assert.equal(research.querySelector(ui).getAttribute('aria-hidden'), 'true');
  research.click();
  assert.equal(clicks, 1);
  assert.equal(icon.getAttribute('title'), 'Open menu · 打开菜单');
  assert.equal(search.getAttribute('title'), 'Find · 搜索');
  assert(!find('[aria-label=Anthropic]').hasAttribute('title'));
  assert.equal(find('#narrow').getAttribute('title'), 'Settings · 设置');
  assert.deepEqual(texts('main'), ['概览', '首页', '下一页', '详情']);
  assert.deepEqual(texts('footer'), ['帮助与安全']);
  assert.deepEqual(texts('aside'), ['本地 Unlisted topic']);
  assert(!calls.some((t) => /Introducing|Private|Ignored|Skipped|Chevron/.test(t)));
  assert.deepEqual(
    [...document.querySelectorAll('h3 [data-hangjian-zh]:not([data-hangjian-zh=ui])')].map(
      (e) => e.textContent,
    ),
    ['推出 Claude Sonnet 0.1', '推出 Fable 0.2 和 Mythos 0.3'],
  );
  assert.deepEqual(texts('[role=dialog]'), []);
  const dlg = find('[role=dialog]');
  dlg.removeAttribute('hidden');
  emit(dlg, 'attributes');
  await tick();
  assert.deepEqual(texts('[role=dialog]'), ['关闭']);
  const card = document.createElement('a');
  card.innerHTML =
    '<span data-component="Caption"><span class="metaPart">Announcements</span><span class="metaPart">Dec 16, 2026</span></span><img><span data-component="Headline">Improving the hardware standard</span>';
  dlg.append(card);
  emit(dlg, 'childList', [card]);
  await tick();
  assert.deepEqual(texts('[role=dialog] a'), ['公告', '本地 Improving the hardware standard']);
  assert(!calls.some((t) => t.includes('Dec 16') || t.includes('Announcements')));
  const headline = card.querySelector('[data-component=Headline]').firstChild;
  headline.nodeValue = 'Working with Claude';
  emit(headline, 'characterData');
  await tick();
  assert.deepEqual(texts('[role=dialog] a'), ['公告', '本地 Working with Claude']);
  card.remove();
  emit(dlg, 'childList', [], [card]);
  dlg.setAttribute('hidden', '');
  const menu = document.createElement('div');
  menu.setAttribute('role', 'menu');
  menu.innerHTML =
    '<a role="menuitem"><span>Alignment</span></a><div role="menuitemcheckbox">Show more</div>';
  document.body.append(menu);
  emit(document.body, 'childList', [menu]);
  await tick();
  assert.deepEqual(texts('[role=menu]'), ['对齐', '显示更多']);
  const name = menu.querySelector('span').firstChild;
  name.nodeValue = 'Engineering';
  emit(name, 'characterData');
  icon.setAttribute('aria-label', 'Close menu');
  emit(icon, 'attributes');
  await tick();
  assert.equal(icon.getAttribute('title'), 'Close menu · 关闭菜单');
  icon.setAttribute('aria-label', 'Open menu');
  emit(icon, 'attributes');
  assert.deepEqual(texts('[role=menu]'), ['工程', '显示更多']);
  emit(nav, 'childList', [research]);
  resize();
  await tick();
  assert.deepEqual(texts('nav'), expectNav);
  const form = document.createElement('form');
  form.id = 'privacy';
  form.innerHTML = `<fieldset><legend>Email preferences</legend>
    <label><input type="checkbox" value="PRIVATE token" /> Allow notifications</label>
    <label>Delivery time<select><option>PRIVATE selection</option></select></label>
    <label>Extra comments<textarea>PRIVATE response</textarea></label>
    <input aria-describedby="help other" value="PRIVATE name">
    <p id="help">Choose when to receive notifications for this account. <a href="/docs">Learn more</a></p>
    <p class="note">This is a longer explanation for testing a setting that previously exceeded the navigation label length limit.</p>
    <button type="submit">Save</button>
    <p>PRIVATE unmarked paragraph</p>
    <p class="note" role="alert">PRIVATE error</p>
    <p class="note" hidden>PRIVATE hidden</p>
    <p class="note" translate="no">PRIVATE ignored</p>
    <textarea>PRIVATE draft</textarea><output>PRIVATE result</output>
    <div role="textbox"><label>PRIVATE draft</label></div>
    <div contenteditable><p class="note">PRIVATE editable</p></div>
    </fieldset>`;
  find('main').append(form);
  emit(find('main'), 'childList', [form]);
  await tick();
  assert.deepEqual(texts('#privacy'), [
    '本地 Email preferences',
    '本地 Allow notifications',
    '本地 Delivery time',
    '本地 Extra comments',
    '本地 Choose when to receive notifications for this account. Learn more',
    '本地 This is a longer explanation for testing a setting that previously exceeded the navigation label length limit.',
    '保存',
  ]);
  assert.equal(find('#help a').textContent, 'Learn more');
  assert(!calls.some((s) => /private/i.test(s)));
  msg('codex');
  await tick();
  assert.equal(texts('#privacy').length, 7);
  assert(!sent.some((t) => /preferences|notifications|longer explanation|Save|PRIVATE/i.test(t)));
  form.remove();
  emit(find('main'), 'childList', [], [form]);
  assert.equal(form.querySelector(ui), null);
  assert.deepEqual(texts('nav'), expectNav);
  assert.equal(sent.length, 4, JSON.stringify(sent));
  assert(
    !sent.some((t) =>
      /search|Overview|topic|Company|Settings|Engineering|Next|Help|Home|close|^Details|Ignored|Skipped|Private/i.test(
        t,
      ),
    ),
  );
  menu.remove();
  emit(document.body, 'childList', [], [menu]);
  await tick();
  assert.equal(menu.querySelector(ui), null);
  document.body.append(menu);
  emit(document.body, 'childList', [menu]);
  await tick();
  assert.deepEqual(texts('[role=menu]'), ['工程', '显示更多']);
  assert.equal(sent.length, 4);
  menu.remove();
  msg('stop');
  await tick();
  assert.equal(observers.length, 0);
  assert.equal(document.body.innerHTML, first);
  console.log(
    'PASS: 6 nav labels, icons, crowded toolbar, nested labels, dialog, accordion, footer, tabs, breadcrumb, pagination, dynamic menu, resize, model names, local-only UI, restore',
  );
})().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
