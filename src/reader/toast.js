import { set } from './dom.js';

export function createToast(stop) {
  let toast, toastTimer;
  function clearToast() {
    clearTimeout(toastTimer);
    toast?.remove();
    toast = null;
  }
  function tell(text, action) {
    clearToast();
    const div = document.createElement('div');
    toast = div;
    div.dataset.hangjianToast = '';
    div.translate = false;
    set(div, {
      all: 'initial',
      position: 'fixed',
      bottom: '24px',
      right: '18px',
      'z-index': '2147483647',
      display: 'block',
      'max-width': 'calc(100vw - 36px)',
    });
    const root = div.attachShadow({ mode: 'closed' });
    const box = document.createElement('div');
    box.style.cssText =
      'display:flex;align-items:center;gap:14px;background:#133d36;color:white;box-shadow:0 4px 28px #0002;border-radius:14px;padding:14px 18px;font:14px/1.5 system-ui;max-width:340px';
    box.textContent = 'Hangjian　' + text;
    const button = (label, fn) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.textContent = label;
      btn.style.cssText =
        'cursor:pointer;white-space:nowrap;font:inherit;color:#e6ffd7;background:transparent;border:1px solid #fff5;border-radius:8px;padding:4px 8px';
      btn.addEventListener('click', (ev) => {
        if (ev.isTrusted) {
          clearToast();
          fn();
        }
      });
      box.append(btn);
    };
    if (action) button('启用本地翻译', action);
    button('关闭', () => {
      if (action) stop();
    });
    root.append(box);
    document.body.append(div);
    if (!action) toastTimer = setTimeout(clearToast, 5500);
  }

  return { tell, clearToast };
}
