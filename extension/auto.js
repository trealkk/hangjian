// Opted-in sites only. Signal that a second automatic translation isn't needed.
(() => {
  const mark = () => {
    if (!document.head) return false;
    if (!document.head.querySelector('meta[name="google"][content="notranslate"]')) {
      const meta = document.createElement('meta');
      meta.name = 'google';
      meta.content = 'notranslate';
      meta.dataset.hangjianAuto = '';
      document.head.append(meta);
    }
    return true;
  };
  if (!mark()) {
    const observer = new MutationObserver(() => {
      if (mark()) observer.disconnect();
    });
    observer.observe(document, { subtree: true, childList: true });
  }
  const launch = () => globalThis.__hangjianReader?.auto();
  if (document.readyState === 'loading')
    document.addEventListener('DOMContentLoaded', launch, { once: true });
  else launch();
})();
