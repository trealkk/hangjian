import { caption } from '../shared/caption.js';
import { base } from '../shared/settings.js';

const el = (id) => document.getElementById(id);
const styleKeys = [
  'zhSize',
  'srcSize',
  'opacity',
  'offset',
  'zhColor',
  'srcColor',
  'background',
  'sourceFirst',
];
const style = (c) => Object.fromEntries(styleKeys.map((key) => [key, c[key]]));
const looks = {
  standard: style(base),
  light: { ...style(base), zhSize: 20, srcSize: 15, opacity: 36, offset: 9 },
  warm: {
    ...style(base),
    zhColor: '#ffe1a0',
    srcColor: '#ffefd9',
    background: '#211711',
    opacity: 83,
    zhSize: 24,
  },
};

export function createPreview(current, commit) {
  const draw = caption(el('stage'));
  const screen = el('screen'),
    dialog = el('enlarged'),
    expand = el('expand');
  const buttons = [...document.querySelectorAll('[data-look]')];
  let previous;
  function apply(preset) {
    previous = style(current());
    el('undo').hidden = false;
    commit(preset);
  }
  function render() {
    const c = current();
    if (screen.clientWidth) {
      el('stage').style.bottom =
        Math.min(screen.clientHeight * 0.4, Math.max(28, (screen.clientHeight * c.offset) / 100)) + 'px';
      draw(
        c,
        '灯塔亮起时，我们正好抵达海边。',
        'We reached the shore just as the lighthouse lit up.',
        screen.clientWidth,
      );
    }
    for (const key of ['zhSize', 'srcSize', 'opacity', 'offset']) {
      const input = el(key);
      input.style.setProperty('--fill', (100 * (c[key] - input.min)) / (input.max - input.min) + '%');
      document.querySelector('output[for="' + key + '"]').textContent =
        c[key] + (key.endsWith('Size') ? ' px' : '%');
    }
    for (const button of buttons) {
      const selected = styleKeys.every((key) => looks[button.dataset.look][key] === c[key]);
      button.setAttribute('aria-pressed', String(selected));
    }
  }
  for (const button of buttons) button.onclick = () => apply(looks[button.dataset.look]);
  el('reset').onclick = () => apply(looks.standard);
  el('undo').onclick = () => {
    el('undo').hidden = true;
    commit(previous);
  };
  function updateExpand(open) {
    expand.title = open ? '退出放大预览' : '放大预览';
    expand.setAttribute('aria-label', expand.title);
    expand
      .querySelector('path')
      .setAttribute('d', open ? 'M5 5l14 14M5 19L19 5' : 'M9 4H4v5m11-5h5v5M4 15v5h5m6 0h5v-5');
    expand.focus({ preventScroll: true });
    render();
  }
  expand.onclick = () => {
    if (dialog.open) return dialog.close();
    dialog.append(screen);
    dialog.showModal();
    updateExpand(true);
  };
  dialog.onclick = (e) => {
    if (e.target === dialog) dialog.close();
  };
  dialog.onclose = () => {
    el('frame').append(screen);
    updateExpand(false);
  };
  new ResizeObserver(render).observe(screen);
  return { render };
}
