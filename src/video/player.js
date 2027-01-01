import { selectPlayer } from './detect.js';
import { xSite, xKey, xRoot } from './x.js';
export { clean, cueText } from './text.js';
export const yt = location.hostname === 'www.youtube.com';
export const videoKey = (v) =>
  yt
    ? location.pathname.match(/^\/shorts\/([^/]+)/)?.[1] ||
      new URL(location.href).searchParams.get('v') ||
      location.pathname
    : xSite
      ? xKey(v)
      : v.currentSrc || v.src || v.srcObject;
export function tracks(v) {
  return [...(v.textTracks || [])].filter(
    (t) =>
      ['subtitles', 'captions'].includes(t.kind) && (!t.language || /^(en|ja|und)(-|$)/i.test(t.language)),
  );
}
export const player = () => selectPlayer();
export const container = (v) =>
  yt ? v.closest('#movie_player,#shorts-player,.html5-video-player') : xSite ? xRoot(v) : null;
export const cc = (v) => container(v)?.querySelector('.ytp-subtitles-button');
