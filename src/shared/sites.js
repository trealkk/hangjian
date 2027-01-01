const youTube = 'https://www.youtube.com/*',
  xOrigin = 'https://x.com/*';
const videoFiles = ['video.js'];
const readerFiles = ['reader.js'];

async function syncScript(id, pattern, js, runAt, on) {
  const [previous] = await chrome.scripting.getRegisteredContentScripts({ ids: [id] });
  if (!on) {
    if (previous) await chrome.scripting.unregisterContentScripts({ ids: [id] });
    return;
  }
  const row = { id, matches: [pattern], js, runAt, persistAcrossSessions: true };
  if (!previous) await chrome.scripting.registerContentScripts([row]);
  else if (
    String(previous.js) !== String(js) ||
    String(previous.matches) !== pattern ||
    previous.runAt !== runAt
  )
    await chrome.scripting.updateContentScripts([row]);
}
function registerVideo(on, pattern = youTube) {
  const id = pattern === xOrigin ? 'hj-x-captions' : 'hj-youtube-captions';
  return syncScript(id, pattern, videoFiles, 'document_idle', on);
}
export function registerReader(id, pattern, on) {
  return syncScript(id, pattern, [...readerFiles, 'auto.js'], 'document_start', on);
}

async function releaseOrigin(pattern) {
  const scripts = await chrome.scripting.getRegisteredContentScripts();
  if (!scripts.some((x) => x.matches.includes(pattern)))
    await chrome.permissions.remove({ origins: [pattern] });
}
async function pin(on, pattern = youTube) {
  if (![youTube, xOrigin].includes(pattern)) return false;
  if (on && !(await chrome.permissions.request({ origins: [pattern] }))) return false;
  await registerVideo(on, pattern);
  await chrome.storage.local.set({ [pattern === xOrigin ? 'xPin' : 'ytPin']: on });
  if (!on) await releaseOrigin(pattern);
  else {
    const tabs = await chrome.tabs.query({ url: pattern });
    await Promise.allSettled(
      tabs
        .filter((t) => !t.discarded)
        .map((t) => chrome.scripting.executeScript({ target: { tabId: t.id }, files: videoFiles })),
    );
  }
  return true;
}

// All manual and automatic entry points share the exact same bundle lists.
export async function ensureContent(tabId, kind) {
  const reading = kind === 'reader';
  const query = () =>
    chrome.tabs.sendMessage(tabId, reading ? { hj: 'status' } : { videoAction: 'status' }, { frameId: 0 });
  // Another content script in the same tab can leave a status request unanswered.
  const status = await query().catch(() => null);
  if (status) return status;
  await chrome.scripting.executeScript({ target: { tabId }, files: reading ? readerFiles : videoFiles });
  const ready = await query();
  if (!ready) throw Error('当前页面未能加载 Hangjian');
  return ready;
}
export async function siteId(pattern) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(pattern));
  return (
    'hj-' +
    Array.from(new Uint8Array(digest))
      .map((n) => n.toString(16).padStart(2, '0'))
      .join('')
      .slice(0, 32)
  );
}
export async function setReaderAuto(id, pattern, on) {
  if (on && !(await chrome.permissions.request({ origins: [pattern] }))) return false;
  await registerReader(id, pattern, on);
  await chrome.storage.local.set({ [id]: on });
  if (!on) await releaseOrigin(pattern);
  return true;
}
export { youTube, xOrigin, registerVideo, releaseOrigin, pin };
