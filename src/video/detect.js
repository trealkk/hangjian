// Chrome serializes this function for the popup probe. Keep it self-contained,
// and use the very same selection rules in the content script.
export function selectPlayer(probe = false) {
  const url = new URL(location.href);
  const yt = url.hostname === 'www.youtube.com';
  const x = /^(?:(?:www|mobile)\.)?(?:x|twitter)\.com$/.test(url.hostname);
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
  } else if (x) {
    let best = -1;
    const full = document.fullscreenElement;
    for (const v of document.querySelectorAll('video')) {
      const root = v.closest('[data-testid="videoPlayer"],[data-testid="videoComponent"]');
      if (!root || !visible(v) || (full && !full.contains(v))) continue;
      if (
        v.closest('[data-testid="gif"],[data-testid="gifPlayer"]') ||
        root.querySelector('[data-testid="gifBadge"]') ||
        /\/tweet_video\//.test(v.currentSrc)
      )
        continue;
      const r = v.getBoundingClientRect();
      const height = Math.min(innerHeight, r.bottom) - Math.max(0, r.top);
      const width = Math.min(innerWidth, r.right) - Math.max(0, r.left);
      if (height < 60 || width < 120) continue;
      const ratio = (height * width) / (Math.min(innerHeight, r.height) * Math.min(innerWidth, r.width));
      const score =
        (v.closest('[role="dialog"]') ? 10 : 0) +
        (!v.paused && !v.ended ? 3 : 0) +
        ratio * 2 +
        Math.min(1, width / innerWidth) -
        Math.abs((r.top + r.bottom) / 2 - innerHeight / 2) / innerHeight;
      if (score > best) {
        best = score;
        choice = v;
      }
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
