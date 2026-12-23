import { selectPlayer } from './detect.js';
export const yt = location.hostname === 'www.youtube.com';
export const clean = (s) =>
  String(s || '')
    .replace(/<[^>\n]{1,80}>/g, '')
    .replace(/&amp;/g, '&')
    .replace(/&gt;/g, '>')
    .replace(/&lt;/g, '<')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 600);
export const videoKey = (v) =>
  yt
    ? location.pathname.match(/^\/shorts\/([^/]+)/)?.[1] ||
      new URL(location.href).searchParams.get('v') ||
      location.pathname
    : v.currentSrc || v.src || v.srcObject;
export function tracks(v) {
  return [...(v.textTracks || [])].filter(
    (t) =>
      ['subtitles', 'captions'].includes(t.kind) && (!t.language || /^(en|ja|und)(-|$)/i.test(t.language)),
  );
}
export const player = () => selectPlayer();
export const container = (v) => (yt ? v.closest('#movie_player,#shorts-player,.html5-video-player') : null);
export const cc = (v) => container(v)?.querySelector('.ytp-subtitles-button');
export function cueText(t) {
  return clean([...(t?.activeCues || [])].map((c) => c.text).join(' '));
}
