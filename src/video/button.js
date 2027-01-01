import { xSite } from './x.js';
import { cc, container } from './player.js';
import { engine } from '../shared/settings.js';
export function createButton({ getSession, getConfig, toggle }) {
  let button, mounted;
  function decorate() {
    if (!button) return;
    const enabled = !!getSession();
    const ad = !enabled && button.closest('.ad-showing,.ad-interrupting');
    button.disabled = !!ad;
    button.style.opacity = ad ? '.45' : '';
    const title = ad
      ? 'Hangjian · 广告结束后可翻译'
      : enabled
        ? 'Hangjian · 关闭字幕翻译'
        : xSite
          ? 'Hangjian · 翻译本条视频字幕，可选本机听译'
          : engine(getConfig()) === 'hybrid'
            ? 'Hangjian · Chrome 先译，同时把本视频字幕分批发送给 OpenAI 精译，使用 Codex 额度'
            : 'Hangjian · 开启本地字幕翻译';
    button.setAttribute('aria-pressed', String(enabled));
    button.title = title;
    button.setAttribute('aria-label', title);
    button.firstElementChild.style.cssText =
      'display:inline-grid;place-items:center;width:23px;height:20px;border:1.5px solid currentColor;border-radius:5px;line-height:1;font:600 14px/1 system-ui;box-sizing:border-box;color:' +
      (enabled ? '#b8ffdc' : 'white') +
      ';background:' +
      (enabled ? '#165448' : '#0003');
  }
  function mount(v) {
    const bar = xSite
      ? container(v)
      : cc(v)?.parentElement || container(v)?.querySelector('.ytp-right-controls');
    if (!bar) {
      button?.remove();
      return;
    }
    if (bar === button?.parentElement && mounted === v) {
      if (button.disabled !== (!getSession() && !!bar.closest('.ad-showing,.ad-interrupting'))) decorate();
      return;
    }
    button?.remove();
    mounted = v;
    button = document.createElement('button');
    button.type = 'button';
    button.className = xSite ? 'notranslate' : 'ytp-button notranslate';
    button.dataset.hjVideo = '';
    button.style.cssText =
      'position:relative;display:inline-flex;align-items:center;justify-content:center;vertical-align:top;min-width:35px;pointer-events:auto';
    if (xSite)
      button.style.cssText =
        'all:initial;position:absolute;top:10px;left:10px;display:grid;place-items:center;z-index:20;cursor:pointer;width:34px;height:30px;border-radius:9px;color:white;background:#07191ebd;box-shadow:0 1px 5px #0003;pointer-events:auto';
    const mark = document.createElement('span');
    mark.textContent = '译';
    button.append(mark);
    button.addEventListener('click', (e) => {
      if (!e.isTrusted) return;
      e.preventDefault();
      e.stopPropagation();
      toggle(xSite ? v : undefined);
    });
    const before = cc(v);
    if (xSite) bar.append(button);
    else bar.insertBefore(button, before?.parentElement === bar ? before : bar.firstChild);
    decorate();
  }

  return {
    decorate,
    mount,
    remove() {
      button?.remove();
      button = mounted = null;
    },
  };
}
