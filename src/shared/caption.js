import { mode } from './settings.js';
// The options preview and real player share the same renderer.
export function caption(root) {
  const box = document.createElement('div'),
    zh = document.createElement('div'),
    source = document.createElement('div');
  box.style.cssText =
    'display:none;max-width:91%;border-radius:7px;padding:.32em .68em;text-align:center;overflow-wrap:anywhere;text-wrap:balance;white-space:pre-line;font:16px/1.38 system-ui,"PingFang SC","Microsoft YaHei",sans-serif;text-shadow:0 1px 3px #0009;pointer-events:none';
  zh.lang = 'zh-Hans';
  zh.style.fontWeight = '550';
  box.append(zh, source);
  root.append(box);
  return (c, chinese, original, width) => {
    const scale = Math.max(0.73, Math.min(1.4, width / 810));
    box.style.display = chinese ? 'flex' : 'none';
    box.style.gap = '2px';
    box.style.flexDirection = c.sourceFirst ? 'column-reverse' : 'column';
    box.style.background =
      c.background +
      Math.round(c.opacity * 2.55)
        .toString(16)
        .padStart(2, '0');
    zh.style.fontSize = Math.round(c.zhSize * scale) + 'px';
    source.style.fontSize = Math.round(c.srcSize * scale) + 'px';
    zh.style.color = c.zhColor;
    source.style.color = c.srcColor;
    const second = mode(c) === 'dual' ? original : '';
    if (zh.textContent !== chinese) zh.textContent = chinese;
    if (source.textContent !== second) source.textContent = second;
    source.style.display = source.textContent ? 'block' : 'none';
  };
}
