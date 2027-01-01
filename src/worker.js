import { youTube, xOrigin, registerVideo, registerReader, ensureContent, siteId } from './shared/sites.js';
const nativeName = 'cn.hangjian.reader';
function badge(tabId, text = '', title = 'Hangjian · 双语阅读') {
  Promise.all([
    chrome.action.setBadgeBackgroundColor({ tabId, color: text === '!' ? '#A44222' : '#176453' }),
    chrome.action.setBadgeText({ tabId, text }),
    chrome.action.setTitle({ tabId, title }),
  ]).catch(() => {});
}
chrome.runtime.onMessage.addListener((msg, sender) => {
  if (sender.id !== chrome.runtime.id) return;
  if (msg?.type === 'badge' && sender.tab?.id && !sender.frameId) {
    badge(
      sender.tab.id,
      String(msg.text || '').slice(0, 4),
      String(msg.title || 'Hangjian · 双语阅读').slice(0, 120),
    );
  }
});
chrome.runtime.onConnect.addListener((port) => {
  const s = port.sender;
  if (port.name === 'hj-speech') {
    if (
      s?.id !== chrome.runtime.id ||
      !s.tab?.id ||
      s.frameId !== 0 ||
      !/^https:\/\/(?:(?:www|mobile)\.)?(?:x|twitter)\.com\//i.test(s.url || '')
    ) {
      port.disconnect();
      return;
    }
    const host = chrome.runtime.connectNative('cn.hangjian.speech');
    let ready = false,
      started = false;
    port.onMessage.addListener((msg) => {
      if (!started && ['en-US', 'ja-JP'].includes(msg?.lang)) {
        started = true;
        host.postMessage({ lang: msg.lang });
      } else if (ready && typeof msg?.pcm === 'string' && msg.pcm.length <= 10924) {
        host.postMessage({ pcm: msg.pcm });
      } else port.disconnect();
    });
    host.onMessage.addListener((msg) => {
      if (msg.ready) ready = true;
      try {
        port.postMessage(msg);
      } catch {
        host.disconnect();
      }
    });
    port.onDisconnect.addListener(() => host.disconnect());
    host.onDisconnect.addListener(() => {
      void chrome.runtime.lastError;
      port.disconnect();
    });
    return;
  }
  const local = port.name === 'hj-model',
    video = port.name === 'hj-subtitles';
  if (
    (!local && !video && port.name !== 'hj-translate') ||
    s?.id !== chrome.runtime.id ||
    !s.tab?.id ||
    s.frameId !== 0 ||
    !/^https?:/.test(s.url || '')
  ) {
    port.disconnect();
    return;
  }
  let bridge = null,
    done = false;
  function send(result) {
    if (!done) {
      done = true;
      try {
        port.postMessage(result);
      } catch {}
    }
  }
  port.onDisconnect.addListener(() => {
    done = true;
    bridge?.disconnect();
  });
  port.onMessage.addListener((msg) => {
    if (bridge || done) return;
    if (!local && !Array.isArray(msg.texts)) return send({ error: '段落无效。' });
    if (local && (typeof msg.text !== 'string' || typeof msg.model !== 'string'))
      return send({ error: '请先选择本地模型' });
    try {
      bridge = chrome.runtime.connectNative(nativeName);
      bridge.onMessage.addListener(send);
      bridge.onDisconnect.addListener(() => {
        void chrome.runtime.lastError;
        send({ error: '本机连接程序不可用，请检查 Hangjian 安装目录。' });
      });
      bridge.postMessage(
        local
          ? { op: 'local', text: msg.text, model: msg.model }
          : { op: 'translate', texts: msg.texts, video },
      );
    } catch {
      send({ error: '本机连接程序不可用。' });
    }
  });
});
let discovery;
function discover(refresh) {
  if (!refresh && discovery && Date.now() - discovery.time < 60000) return discovery.promise;
  const promise = chrome.runtime
    .sendNativeMessage(nativeName, { op: 'discover' })
    .then((data) => (data?.codex ? data : { error: '请更新本机连接程序' }))
    .catch(() => ({ error: '未安装本机连接程序' }));
  discovery = { time: Date.now(), promise };
  return promise;
}
chrome.runtime.onMessage.addListener((msg, s, reply) => {
  if (s.id !== chrome.runtime.id) return;

  if (msg?.type === 'discover') {
    const url = s.url?.split('#')[0];
    if (url !== chrome.runtime.getURL('options.html') && url !== chrome.runtime.getURL('popup.html'))
      return;
    discover(msg.refresh === true).then(reply, () => reply({ error: '暂时无法连接本机程序' }));
    return true;
  }
  if (msg?.type !== 'probe' || s.url?.split('#')[0] !== chrome.runtime.getURL('options.html')) return;
  const payload = msg.model
    ? { op: 'local', model: msg.model, text: 'A short walk takes us to the river.' }
    : { op: 'models' };
  chrome.runtime
    .sendNativeMessage(nativeName, payload)
    .then(reply, () => reply({ error: '请检查本机连接程序' }));
  return true;
});
chrome.commands.onCommand.addListener(async (command, tab) => {
  if (!['toggle-local', 'translate-selection'].includes(command) || !tab?.id) return;
  try {
    await ensureContent(tab.id, 'reader');
    const hj = command === 'translate-selection' ? 'selection' : 'toggle';
    await chrome.tabs.sendMessage(tab.id, { hj }, { frameId: 0 });
  } catch {
    badge(tab.id, '!', '此页无法翻译，请打开普通网页。');
  }
});
chrome.tabs.onUpdated.addListener((tabId, change) => {
  if (change.status === 'loading') badge(tabId);
});

// Chrome can discard dynamically registered scripts when an unpacked extension
// is reloaded. Recreate only previously opted-in, still-granted HTTPS origins.
async function restoreAuto() {
  const [{ origins = [] }, registered, saved] = await Promise.all([
    chrome.permissions.getAll(),
    chrome.scripting.getRegisteredContentScripts(),
    chrome.storage.local.get(null),
  ]);
  const exact = origins.filter((p) => /^https:\/\/[\w.-]+\/\*$/.test(p));
  await registerVideo(!!saved.ytPin && exact.includes(youTube));
  await registerVideo(!!saved.xPin && exact.includes(xOrigin), xOrigin);
  const migrated = {};
  for (const pattern of exact) {
    const id = await siteId(pattern);
    // In v1.0 exact HTTPS grants were requested only by the auto-translation switch.
    const migrating =
      !saved.autoMigrated && !(saved.ytPin && pattern === youTube) && !(saved.xPin && pattern === xOrigin);
    const enabled = saved[id] ?? (migrating || registered.some((s) => s.id === id));
    if (!enabled) {
      await registerReader(id, pattern, false);
      continue;
    }
    migrated[id] = true;
    await registerReader(id, pattern, true);
  }
  await chrome.storage.local.set({ ...migrated, autoMigrated: true });
}
chrome.runtime.onInstalled.addListener(() =>
  restoreAuto().catch((err) => console.warn('无法恢复站点设置', err.message)),
);
chrome.runtime.onStartup.addListener(() =>
  restoreAuto().catch((err) => console.warn('无法恢复站点设置', err.message)),
);
