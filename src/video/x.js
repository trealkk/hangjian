import { clean } from './text.js';

export const xSite = /^(?:(?:www|mobile)\.)?(?:x|twitter)\.com$/.test(location.hostname);
export const xRoot = (v) =>
  v.closest('[data-testid="videoPlayer"]') || v.closest('[data-testid="videoComponent"]');

// A recycled <video> can keep the same blob URL while X replaces the post.
export function xKey(v) {
  const link = v.closest('article')?.querySelector('a[href*="/status/"] time')?.closest('a');
  return [link?.pathname || '', v.currentSrc || v.src || v.poster || ''].join('|');
}

const captionSelector = [
  '[data-testid="videoPlayerCaptions"]',
  '[data-testid="videoCaptions"]',
  '[data-testid="videoPlayerSubtitles"]',
  '[data-testid="videoSubtitles"]',
  '[data-testid="captions"]',
  '[data-testid="subtitles"]',
  '.vjs-text-track-display',
].join(',');
export function xCaptionNode(v) {
  const root = xRoot(v);
  return (
    root &&
    [...root.querySelectorAll(captionSelector)].find(
      (node) =>
        !node.closest('button,[role=button],[role=switch],[hidden],[aria-hidden=true],[data-hj-video]') &&
        node.checkVisibility?.({ visibilityProperty: true }) !== false &&
        node.childElementCount < 40,
    )
  );
}
export function xText(v) {
  const node = xCaptionNode(v);
  return node ? clean(node.innerText || node.textContent) : '';
}
export function xCC(v) {
  const root = xRoot(v);
  return (
    root &&
    [...root.querySelectorAll('button,[role="button"],[role="switch"]')].find((b) => {
      const label = b.getAttribute('aria-label') || b.getAttribute('title') || '';
      return (
        !b.disabled &&
        b.getAttribute('aria-disabled') !== 'true' &&
        (/^(?:CC|(?:turn (?:on|off) )?(?:closed )?(?:captions|subtitles)|(?:开启|关闭|打开)?(?:隐藏式)?字幕)$/i.test(
          label.trim(),
        ) ||
          /^(?:closedCaptions|captionsButton|subtitlesButton|videoPlayerCaptionButton)$/i.test(
            b.dataset.testid || '',
          ))
      );
    })
  );
}
export const ccState = (b) => b?.getAttribute('aria-pressed') ?? b?.getAttribute('aria-checked');
// Only click a real, explicit off switch. A captions menu is user-controlled.
export function enableXCC(s) {
  if (s.xTried || s.track || s.speech || xCaptionNode(s.v)) return;
  const b = xCC(s.v);
  if (!b || ccState(b) !== 'false' || b.hasAttribute('aria-haspopup')) return;
  s.xTried = b;
  b.click();
}
export function restoreXCC(s) {
  const b = s.xTried;
  if (b?.isConnected && b === xCC(s.v) && ccState(b) === 'true' && xKey(s.v) === s.key) b.click();
}
