// Chrome serializes this function for the popup probe. Keep it self-contained,
// and use the very same selection rules in the content script.
export function selectPlayer(probe = false) {
  const url = new URL(location.href);
  const yt = url.hostname === 'www.youtube.com';
  const shorts = /^\/shorts\/[^/]+/.test(url.pathname);
  const visible = (v) => {
    if (!v.isConnected || v.closest('[hidden],[inert],[aria-hidden=true]')) return false;
    if (v.checkVisibility?.({ visibilityProperty: true, opacityProperty: true }) === false) return false;
    const rect = v.getBoundingClientRect();
    return (
      rect.width >= 160 &&
      rect.height >= 80 &&
      rect.bottom > 0 &&
      rect.right > 0 &&
      rect.top < innerHeight &&
      rect.left < innerWidth
    );
  };
  let choice = null;
  if (yt) {
    if (url.pathname === '/watch' && url.searchParams.get('v')) {
      choice = document.querySelector('#movie_player video.html5-main-video,#movie_player video');
    } else if (shorts) {
      const list = [
        ...document.querySelectorAll(
          'ytd-reel-video-renderer video,#shorts-player video,.html5-video-player video',
        ),
      ].filter(visible);
      choice =
        list.find((v) => v.closest('ytd-reel-video-renderer[is-active]')) ||
        list.find((v) => !v.paused) ||
        list[0];
    }
  } else {
    let score = -1;
    for (const v of document.querySelectorAll('video')) {
      const usable = [...(v.textTracks || [])].some(
        (t) =>
          ['subtitles', 'captions'].includes(t.kind) &&
          (!t.language || /^(en|ja|und)(-|$)/i.test(t.language)),
      );
      if (!usable || !visible(v) || (v.loop && v.muted && !v.controls)) continue;
      const weight = (!v.paused ? 4 : 0) + (v.controls ? 2 : 0) + Math.min(1, v.clientWidth / 1200);
      if (weight > score) {
        choice = v;
        score = weight;
      }
    }
  }
  return probe ? !!choice : choice || null;
}
