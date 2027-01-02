import { startTrial } from './trial.js';
import { provider, codexReady } from './shared/models.js';
import { base, read, readingStyle } from './shared/settings.js';
import { startVideo } from './video/panel.js';
import { ensureContent, siteId, setReaderAuto } from './shared/sites.js';
const el = (id) => document.getElementById(id);
const primary = el('primary'),
  codex = el('codex'),
  auto = el('auto');
el('appVersion').textContent = chrome.runtime.getManifest().version;
const standaloneTrial = startTrial();
let connection;
let preferences = base,
  tab,
  pattern,
  scriptId,
  channel,
  ready = false,
  state = { mode: 'off' },
  busy = false;
const message = (hj, extra = {}) => chrome.tabs.sendMessage(tab.id, { hj, ...extra }, { frameId: 0 });
const book = 'M3 5q5-2 9 1 4-3 9-1v14q-5-2-9 1-4-3-9-1ZM12 6v14';
const undo = 'M9 5 3 11l6 6M3 11h11c5 0 7 3 7 8';
function styleButtons(style) {
  for (const b of document.querySelectorAll('[data-style]'))
    b.setAttribute('aria-pressed', String(b.dataset.style === style));
}
function display(s) {
  state = s;
  const on = s.mode !== 'off',
    cloud = s.mode === 'codex';
  el('info').textContent =
    s.error ||
    s.notice ||
    '网页 · ' +
      (preferences.localEngine === 'ollama'
        ? provider(preferences.model) + ' 本机翻译'
        : 'Chrome 本地翻译');
  el('info').parentNode.className =
    'status ' + (s.error || s.blocked ? 'error' : s.busy ? 'busy' : on ? 'active' : '');
  el('count').textContent =
    s.count && !s.blocked
      ? s.local && s.refined
        ? s.refined + ' 段精译 · ' + s.local + ' 段本地'
        : s.count + ' 段'
      : '';
  el('main-icon').setAttribute('d', on ? undo : book);
  primary.querySelector('span').textContent = on
    ? '还原网页原文'
    : preferences.display === 'zh'
      ? '翻译网页 · 仅中文'
      : '开启网页双语';
  primary.disabled = !ready || (s.blocked && !on);
  el('selection').disabled = !ready;
  codex.disabled = !ready || s.blocked;
  const retry = cloud && s.error,
    keep = cloud && !s.error && !s.more;
  codex.querySelector('span').textContent = retry
    ? '重试 Codex 精译'
    : keep
      ? s.busy
        ? '取消精译'
        : '切换为本地翻译'
      : s.more
        ? '继续 Codex 精译'
        : 'Codex 精译正文';
  el('scope').textContent = keep ? (s.busy ? '保留本地译文' : '仅本地') : '仅此页';
  el('privacy').textContent = keep
    ? s.busy
      ? '可关闭面板继续阅读，精译完成后自动替换。'
      : '本次使用了 Codex。其他页面仍默认使用本地翻译。'
    : '精译会将正文发送给 OpenAI，使用 Codex 额度。';
  if (connection && !cloud && !codexReady(connection.codex)) {
    codex.querySelector('span').textContent = '连接 Codex';
    el('scope').textContent = '设置';
    el('privacy').textContent = connection.error || '请先安装并登录 Codex。网页可继续用本机翻译。';
  } else if (connection?.codex === 'apiKey' && !keep) {
    el('privacy').textContent = '精译会将正文发送给 OpenAI，使用已配置的 API 密钥，可能产生费用。';
  }
  if (
    !on &&
    !s.blocked &&
    !s.error &&
    preferences.localEngine === 'ollama' &&
    connection &&
    !connection.models?.includes(preferences.model)
  )
    el('info').textContent = '本机模型未连接 · 可用 Chrome 后备';
  if (s.style) styleButtons(s.style);
}
function warn(t) {
  el('info').textContent = t;
  el('info').parentNode.className = 'status error';
}
async function act(action) {
  if (busy || !ready) return;
  busy = true;
  try {
    display(await message(action));
  } catch {
    warn('网页已切换，请重新打开 Hangjian');
  } finally {
    busy = false;
  }
}
async function site(url) {
  if (url.protocol !== 'https:' || url.hostname.includes(':')) return;
  pattern = 'https://' + url.hostname + '/*';
  scriptId = await siteId(pattern);
  const [scripts, allowed] = await Promise.all([
    chrome.scripting.getRegisteredContentScripts({ ids: [scriptId] }),
    chrome.permissions.contains({ origins: [pattern] }),
  ]);
  auto.checked = !!scripts.length && allowed;
  auto.disabled = false;
}
async function openPopup() {
  const [active] = await chrome.tabs.query({ currentWindow: true, active: true });
  tab = active;
  if (!/^https?:/.test(tab?.url || '')) return standaloneTrial();
  const url = new URL(tab.url);
  el('host').textContent = url.hostname;
  preferences = await read();
  const discovery = chrome.runtime.sendMessage({ type: 'discover' }).catch(() => null);
  discovery.then((result) => {
    connection = result;
    if (ready) display(state);
  });
  startVideo(tab.id, url, () => connection).catch(() => {});
  try {
    const first = await ensureContent(tab.id, 'reader');
    ready = true;
    display(first);
    channel = chrome.tabs.connect(tab.id, { name: 'hj-status', frameId: 0 });
    channel.onMessage.addListener(display);
    channel.onDisconnect.addListener(() => {
      void chrome.runtime.lastError;
      ready = false;
      primary.disabled = codex.disabled = el('selection').disabled = true;
      warn('网页已切换，请重新打开 Hangjian');
    });
    await site(url);
  } catch {
    if (ready) warn('暂时无法更改站点权限');
    else if (url.hostname === 'chromewebstore.google.com') standaloneTrial();
    else warn('此页不允许扩展读取正文，可点「试译一句」检查语言包');
  }
}
primary.onclick = () => act(state.mode === 'off' ? 'local' : 'stop');
el('selection').onclick = async () => {
  try {
    await message('selection');
    window.close();
  } catch {
    warn('网页已切换，请重新打开 Hangjian');
  }
};
codex.onclick = () =>
  connection && !codexReady(connection.codex) && state.mode !== 'codex'
    ? chrome.tabs.create({ url: chrome.runtime.getURL('options.html#models') })
    : act(state.mode === 'codex' && !state.more && !state.error ? 'local' : 'codex');
for (const btn of document.querySelectorAll('[data-style]'))
  btn.onclick = async () => {
    const value = btn.dataset.style;
    styleButtons(value);
    await chrome.storage.local.set({ readingStyle: value });
  };
auto.onchange = async () => {
  const enabled = auto.checked;
  auto.disabled = true;
  try {
    if (!(await setReaderAuto(scriptId, pattern, enabled))) {
      auto.checked = false;
      return;
    }
    if (enabled) {
      if (state.blocked) warn('已开启此站双语，刷新网页生效');
      else if (state.mode === 'off') await act('local');
    }
  } catch {
    auto.checked = !enabled;
    warn('站点权限未更新，请重试');
  } finally {
    auto.disabled = false;
  }
};
chrome.commands.getAll().then((cmds) => {
  const key = cmds.find((c) => c.name === 'toggle-local')?.shortcut;
  el('key').textContent = key?.replace(/Alt\+Shift\+/i, '⌥ ⇧ ') || '';
  const pick = cmds.find((c) => c.name === 'translate-selection')?.shortcut;
  el('selectionKey').textContent = pick?.replace(/Alt\+Shift\+/i, '⌥ ⇧ ') || '';
});
chrome.storage.local.get(['readingStyle', 'quiet']).then((p) => styleButtons(readingStyle(p)));
openPopup().catch(() => warn('请重新打开 Hangjian'));

el('settings').onclick = () => chrome.runtime.openOptionsPage();
