import { codexReady } from '../shared/models.js';
import { selectPlayer } from './detect.js';
import { pin as pinVideo, ensureContent, xOrigin } from '../shared/sites.js';
const el = (id) => document.getElementById(id);
export async function startVideo(tabId, url, connection = () => null) {
  const target = { tabId },
    yt = url.hostname === 'www.youtube.com',
    x = /^(?:(?:www|mobile)\.)?(?:x|twitter)\.com$/.test(url.hostname),
    pinnable = url.origin + '/*' === xOrigin;
  if (
    yt &&
    !(url.pathname === '/watch' && url.searchParams.has('v')) &&
    !/^\/shorts\/[^/]+/.test(url.pathname)
  )
    return;
  if (!yt && !x) {
    const [check] = await chrome.scripting.executeScript({
      target,
      func: selectPlayer,
      args: [true],
    });
    if (!check?.result) return;
  }
  const send = (videoAction, reviewId) =>
    chrome.tabs.sendMessage(tabId, { videoAction, reviewId }, { frameId: 0 });
  const data = await ensureContent(tabId, 'video');
  const btn = el('videoToggle'),
    section = el('videoSection'),
    recap = el('recap'),
    mode = el('mode'),
    fine = el('refine');
  // A captioned clip inside an article is secondary until the user starts it.
  const featured = yt || x;
  if (!featured) el('article').after(section);
  section.classList.toggle('featured', featured);
  let lastRender = '',
    previous = '',
    waiting = false,
    timer,
    pinError = '';
  const pin = el('pin');
  if (x) pin.title = '仅允许 x.com 显示行间翻译按钮';
  pin.onclick = async () => {
    pin.disabled = true;
    try {
      if (await pinVideo(true, pinnable ? xOrigin : undefined)) {
        pin.hidden = true;
        pinError = '';
      } else pinError = '未授权常驻，仍可手动翻译';
    } catch {
      pinError = '请在 Hangjian 设置中开启常驻按钮';
    } finally {
      pin.disabled = false;
    }
  };
  function review(s, info) {
    const row = s.review;
    el('previewLine').hidden = !!row || !s.canReview || !codexReady(info?.codex);
    el('reviewBox').hidden = !row;
    if (!row) return;
    const fee = info?.codex === 'apiKey' ? '可能产生 API 费用。' : '使用 Codex 额度。';
    // Keep scroll and text selection when the player reports a new cue behind the preview.
    if (el('reviewText').textContent !== row.text) {
      el('reviewText').textContent = row.text;
      el('reviewText').scrollTop = 0;
    }
    el('reviewLocal').textContent = row.local ? '本机 · ' + row.local : '';
    el('reviewState').textContent = row.result
      ? '精译 · ' + row.result
      : row.pending
        ? '正在精译，关闭弹窗后仍可回来查看。'
        : (row.error ? row.error + '。' : '') + '仅将上方原文发送给 OpenAI，不上传音频。' + fee;
    el('closeReview').textContent = row.result ? '完成' : row.pending ? '停止精译' : '取消';
    el('sendReview').hidden = !!row.result || !!row.pending || !codexReady(info?.codex);
    el('sendReview').textContent = row.error ? '重新发送这一句' : '确认发送给 Codex';
    el('sendReview').onclick = () => actVideo('reviewLine', row.id);
  }
  function render(s) {
    const signatureState = JSON.stringify([s, connection()?.codex, pinError]);
    if (signatureState === lastRender) return;
    lastRender = signatureState;
    section.hidden = !s || (!s.available && !s.on && !yt);
    if (section.hidden) return;
    const speechChoice = x && s.enabled && !s.on && s.canListen;
    el('listenJa').hidden = el('tryCC').hidden = !speechChoice;
    el('videoTitle').textContent = speechChoice || s.speech ? '视频听译' : x ? '视频翻译' : '视频字幕';
    if (speechChoice)
      s = {
        ...s,
        engine: 'chrome',
        hybrid: false,
        detail: '没找到字幕。选视频里的语言，播放时自动听写并翻译。音频留在本机，首次可能需下载语言包。',
      };
    const info = connection();
    review(s, info);
    if (!codexReady(info?.codex)) {
      if (!s.on && s.engine === 'hybrid') s = { ...s, engine: 'chrome', localOnly: true };
      if (s.on && s.engine === 'chrome') s = { ...s, hybrid: false };
    }
    el('engine').textContent = {
      hybrid: 'Chrome + Codex',
      chrome: 'Chrome 本地',
      ollama: s.provider || '本机模型',
    }[s.engine];
    btn.textContent = !s.enabled
      ? '去设置中启用字幕'
      : s.on
        ? s.speech
          ? '关闭本机听译'
          : '关闭字幕翻译'
        : x
          ? '翻译当前视频'
          : '开启字幕翻译';
    if (speechChoice) {
      btn.textContent = '英语听译';
      el('engine').textContent = '仅本机';
    }
    btn.disabled = s.enabled && !s.available && !s.on;
    btn.setAttribute('aria-pressed', String(s.on));
    pin.hidden = (!yt && !pinnable) || s.pinned || !s.enabled;
    el('videoDetail').textContent = pinError || (s.enabled ? s.detail : '视频字幕功能已关闭');
    el('videoPrivacy').textContent =
      s.enabled && (s.engine === 'hybrid' || s.hybrid)
        ? '精译会将本视频的字幕分批发送给 OpenAI，' +
          (info?.codex === 'apiKey' ? '可能产生 API 费用。' : '使用 Codex 额度。')
        : '';
    mode.hidden = !s.on;
    el('transcript').hidden = !s.on;
    el('transcript').textContent = s.transcript ? '收起文稿' : '字幕文稿';
    el('transcript').setAttribute('aria-pressed', String(!!s.transcript));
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
    btn.onclick = () =>
      s.enabled
        ? actVideo(speechChoice ? 'listenEn' : s.localOnly ? 'local' : 'toggle')
        : chrome.runtime.openOptionsPage();
  }
  async function actVideo(action, reviewId) {
    if (waiting && (action === 'status' || waiting.action !== 'status')) return;
    if (action !== 'status') pinError = '';
    const token = (waiting = { action });
    try {
      const data = await send(action, reviewId);
      if (waiting === token) render(data);
    } catch {
      if (waiting !== token) return;
      clearInterval(timer);
      btn.disabled = true;
      mode.hidden = fine.hidden = el('previewLine').hidden = el('reviewBox').hidden = true;
      el('videoDetail').textContent = '网页已切换，请重新打开 Hangjian';
    } finally {
      if (waiting === token) waiting = false;
    }
  }
  render(data);
  el('previewLine').onclick = () => actVideo('previewLine');
  el('closeReview').onclick = () => actVideo('cancelReview');
  el('listenJa').onclick = () => actVideo('listenJa');
  el('tryCC').onclick = () => actVideo('local');
  el('transcript').onclick = () => actVideo('transcript');
  mode.onclick = () => actVideo('mode');
  if (!section.hidden || yt || x) timer = setInterval(() => actVideo('status'), 1200);
}
