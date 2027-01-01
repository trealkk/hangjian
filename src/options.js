import { provider, modelName } from './shared/models.js';
import { initTerms } from './options/terms.js';
import { base, normalize, mode, engine, readingStyle } from './shared/settings.js';
import { pin as pinVideo, youTube, xOrigin } from './shared/sites.js';
import { initModels } from './options/models.js';
import { createPreview } from './options/preview.js';

const el = (id) => document.getElementById(id);
let c = base,
  pinned = false,
  xPinned = false,
  busy = false,
  saveTimer,
  revision = 0,
  pending = false;
const preview = createPreview(() => c, commit);
let feedback;

function saved(text = '已保存到本机', error = false) {
  el('saved').textContent = text;
  el('saved').classList.toggle('error', error);
}

function setField(field, value) {
  if (field.tagName === 'FIELDSET') {
    for (const radio of field.elements) radio.checked = radio.value === value;
  } else if (field.type === 'checkbox') field.checked = value;
  else field.value = value;
}
function fieldValue(field) {
  if (field.type === 'checkbox') return field.checked;
  return field.type === 'range' ? field.valueAsNumber : field.value;
}
function render() {
  for (const k of Object.keys(c)) {
    const field = el(k);
    if (k === 'model') continue;
    setField(field, c[k]);
  }
  el('xPin').checked = xPinned;
  el('xPin').disabled = busy || (!c.videoEnabled && !xPinned);
  el('ytPin').checked = pinned;
  el('ytPin').disabled = busy || (!c.videoEnabled && !pinned);
  el('videoAuto').disabled = !pinned || !c.videoEnabled;
  el('autoNote').textContent = (pinned ? '' : '先开启常驻按钮。') + '自动翻译只用本机，不消耗 Codex 额度。';
  el('videoNote').textContent =
    engine(c) === 'hybrid'
      ? '字幕会分批发给 OpenAI，使用 Codex 额度。每轮最多 12 批。'
      : engine(c) === 'chrome'
        ? '使用 Chrome 语言包，字幕留在本机。'
        : 'Chrome 先译，' + provider(c.model) + ' 在本机精译。';
  const label = c.model ? provider(c.model) + ' · ' + modelName(c.model) : '选择本机模型…';
  el('localEngine').querySelector('option[value=ollama]').textContent = label;
  el('videoEngine').querySelector('option[value=ollama]').textContent = 'Chrome 先译 + ' + label;
  el('sample').dataset.display = c.display;
  const onlyChinese = mode(c) === 'zh';
  el('srcPanel').hidden = onlyChinese;
  el('sourceFirst').closest('label').hidden = onlyChinese;
  el('zhHint').hidden = !onlyChinese;
  preview.render();
}

// Ignore storage echoes while a newer drag or selection is still in progress.
async function commit(patch, delayed = false) {
  clearTimeout(saveTimer);
  const id = ++revision;
  c = normalize({ ...c, ...patch });
  pending = true;
  if (delayed) preview.render();
  else render();
  const persist = async () => {
    if (id !== revision) return;
    try {
      await chrome.storage.local.set({ hjConfig: c });
      if (id === revision) saved();
    } catch {
      const last = await chrome.storage.local.get('hjConfig').catch(() => null);
      if (id !== revision) return;
      if (last) c = normalize(last.hjConfig);
      render();
      saved('保存失败，请重试', true);
    } finally {
      if (id === revision) pending = false;
    }
  };
  if (delayed) saveTimer = setTimeout(persist, 85);
  else await persist();
}
function changeStyle(value) {
  setField(el('readingStyle'), value);
  el('sample').dataset.style = value;
}
function bindFields() {
  for (const key of Object.keys(base)) {
    if (key === 'model') continue;
    const field = el(key);
    field.onchange = (event) => {
      const value = fieldValue(event.target);
      if ((key === 'videoEngine' || key === 'localEngine') && value === 'ollama' && !c.model) {
        render();
        location.hash = 'models';
        showSection();
        el('detect').focus();
        feedback('请选择模型，再点「用于网页」或「用于字幕」。', true);
        return;
      }
      commit({ [key]: value });
    };
    if (['range', 'color'].includes(field.type))
      field.oninput = () => commit({ [key]: fieldValue(field) }, true);
  }
  el('readingStyle').onchange = async (e) => {
    const style = e.target.value;
    try {
      await chrome.storage.local.set({ readingStyle: style });
      changeStyle(style);
      saved();
    } catch {
      changeStyle(el('sample').dataset.style);
      saved('保存失败，请重试', true);
    }
  };
  el('ytPin').onchange = pin;
  el('xPin').onchange = pin;
}

async function pin(event) {
  const field = event.target,
    x = field.id === 'xPin',
    enabled = field.checked;
  busy = true;
  field.disabled = true;
  try {
    if (!(await pinVideo(enabled, x ? xOrigin : youTube))) {
      saved('未授权，仍可从弹窗手动开启', true);
      return;
    }
    if (x) xPinned = enabled;
    else pinned = enabled;
    if (!x && !pinned && c.videoAuto) await commit({ videoAuto: false });
    else saved();
  } catch {
    saved('无法更新权限，请重新打开设置', true);
  } finally {
    busy = false;
    render();
  }
}

const links = [...document.querySelectorAll('nav a')];
function showSection() {
  const selected = links.find((link) => link.hash === location.hash) || links[0];
  for (const link of links) {
    el(link.hash.slice(1)).hidden = link !== selected;
    if (link === selected) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
  }
  document.title = 'Hangjian · ' + selected.textContent.trim();
  window.scrollTo(0, 0);
}

async function init() {
  el('version').textContent = 'v' + chrome.runtime.getManifest().version;
  const [p, allowed, xAllowed] = await Promise.all([
    chrome.storage.local.get(['hjConfig', 'ytPin', 'xPin', 'hjTerms', 'quiet', 'readingStyle']),
    chrome.permissions.contains({ origins: [youTube] }),
    chrome.permissions.contains({ origins: [xOrigin] }),
  ]);
  c = normalize(p.hjConfig);
  pinned = !!p.ytPin && allowed;
  xPinned = !!p.xPin && xAllowed;
  if (!pinned && c.videoAuto) await commit({ videoAuto: false });
  changeStyle(readingStyle(p));
  feedback = initModels(() => c, saved, commit);
  initTerms(p.hjTerms, saved);
  bindFields();
  render();
  const shortcuts = await chrome.commands.getAll();
  const shortcut = shortcuts.find((cmd) => cmd.name === 'toggle-local')?.shortcut;
  const pick = shortcuts.find((cmd) => cmd.name === 'translate-selection')?.shortcut;
  el('pickHint').hidden = !pick;
  if (pick) el('pickKey').textContent = pick;
  el('keyHint').hidden = !shortcut;
  if (shortcut) el('key').textContent = shortcut;
  chrome.storage.onChanged.addListener((ch, area) => {
    if (area !== 'local') return;
    if (ch.readingStyle) changeStyle(readingStyle({ readingStyle: ch.readingStyle.newValue }));
    if (ch.xPin) xPinned = !!ch.xPin.newValue;
    if (ch.ytPin) pinned = !!ch.ytPin.newValue;
    if (ch.hjConfig && !pending) c = normalize(ch.hjConfig.newValue);
    if ((ch.hjConfig && !pending) || ch.ytPin || ch.xPin) render();
  });
}
addEventListener('hashchange', showSection);
showSection();
init().catch(() => saved('设置加载失败，请刷新页面', true));
