import { pin as pinVideo, ensureContent } from '../shared/sites.js';
const el = (id) => document.getElementById(id);
export async function startVideo(tabId, url) {
  const target = { tabId },
    yt = url.hostname === 'www.youtube.com';
  if (!yt) {
    const [check] = await chrome.scripting.executeScript({
      target,
      func: () => !!document.querySelector('video'),
    });
    if (!check?.result) return;
  }
  const send = (videoAction) => chrome.tabs.sendMessage(tabId, { videoAction }, { frameId: 0 });
  const data = await ensureContent(tabId, 'video');
  const btn = el('videoToggle'),
    section = el('videoSection'),
    recap = el('recap'),
    mode = el('mode'),
    fine = el('refine');
  let previous = '',
    waiting = false,
    timer,
    pinError = '';
  const pin = el('pin');
  pin.onclick = async () => {
    pin.disabled = true;
    try {
      if (await pinVideo(true)) {
        pin.hidden = true;
        pinError = '';
      } else pinError = '未授权常驻，仍可手动翻译';
    } catch {
      pinError = '请在 Hangjian 设置中开启常驻按钮';
    } finally {
      pin.disabled = false;
    }
  };
  function render(s) {
    section.hidden = !s || (!s.available && !s.on && (!yt || url.pathname !== '/watch'));
    if (section.hidden) return;
    el('engine').textContent = { hybrid: 'Chrome + Codex', chrome: 'Chrome 本地', ollama: 'Ollama 本机' }[
      s.engine
    ];
    btn.textContent = !s.enabled ? '去设置中启用字幕' : s.on ? '关闭字幕翻译' : '开启字幕翻译';
    btn.disabled = s.enabled && !s.available && !s.on;
    btn.setAttribute('aria-pressed', String(s.on));
    pin.hidden = !yt || s.pinned || !s.enabled;
    el('videoDetail').textContent = pinError || (s.enabled ? s.detail : '视频字幕功能已关闭');
    el('videoPrivacy').textContent =
      s.enabled && (s.engine === 'hybrid' || s.hybrid)
        ? '精译会将本视频的字幕分批发送给 OpenAI，使用 Codex 额度。'
        : '';
    mode.hidden = !s.on;
    mode.textContent = s.mode === 'dual' ? '仅看中文' : '显示双语';
    mode.title = '仅对本次播放生效';
    const canStartLocal = !s.on && s.enabled && s.available && s.engine === 'hybrid';
    fine.hidden = !s.hybrid && !canStartLocal;
    fine.textContent = !s.on
      ? '本次只用 Chrome 翻译'
      : !s.canRefine
        ? '仅用本地'
        : s.engine === 'hybrid'
          ? '继续 Codex 精译'
          : '开启 Codex 精译';
    fine.onclick = () => actVideo(s.canRefine ? 'refine' : 'local');
    const signature = JSON.stringify(s.history);
    if (signature !== previous) {
      previous = signature;
      recap.hidden = !s.history.length;
      recap.querySelector('ol').replaceChildren(
        ...s.history.map((text) => {
          const item = document.createElement('li');
          item.textContent = text;
          return item;
        }),
      );
    }
    btn.onclick = () => (s.enabled ? actVideo('toggle') : chrome.runtime.openOptionsPage());
  }
  async function actVideo(action) {
    if (waiting && action === 'status') return;
    if (action !== 'status') pinError = '';
    const token = (waiting = {});
    try {
      const data = await send(action);
      if (waiting === token) render(data);
    } catch {
      if (waiting !== token) return;
      clearInterval(timer);
      btn.disabled = true;
      mode.hidden = fine.hidden = true;
      el('videoDetail').textContent = '网页已切换，请重新打开 Hangjian';
    } finally {
      if (waiting === token) waiting = false;
    }
  }
  render(data);
  mode.onclick = () => actVideo('mode');
  if (!section.hidden || yt) timer = setInterval(() => actVideo('status'), 1200);
}
