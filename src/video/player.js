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
    ? new URL(location.href).searchParams.get('v') || location.pathname
    : v.currentSrc || v.src || v.srcObject;
export function tracks(v) {
  return [...(v.textTracks || [])].filter((t) => ['subtitles', 'captions'].includes(t.kind));
}
export function player() {
  if (yt && !(location.pathname === '/watch' && new URL(location.href).searchParams.get('v'))) return null;
  if (yt) return document.querySelector('#movie_player video.html5-main-video,#movie_player video');
  const list = [...document.querySelectorAll('video')].filter(
    (v) => v.isConnected && v.clientWidth >= 160 && v.clientHeight >= 80,
  );
  return list.sort((a, b) => Number(a.paused) - Number(b.paused) || b.clientWidth - a.clientWidth)[0];
}
export const container = (v) => (yt ? v.closest('#movie_player') : null);
export const cc = (v) => container(v)?.querySelector('.ytp-subtitles-button');
export function cueText(t) {
  return clean([...(t?.activeCues || [])].map((c) => c.text).join(' '));
}
