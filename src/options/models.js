import { provider, modelName, preferred } from '../shared/models.js';
const el = (id) => document.getElementById(id);
const packs = { en: '英文', ja: '日文' };
export function initModels(current, saved, commit) {
  function feedback(message, err = false) {
    const node = el('modelStatus');
    node.hidden = false;
    node.textContent = message;
    node.classList.toggle('error', err);
  }
  const field = el('model');
  const active = () => field.value;
  let available = [];
  function controls(busy = false) {
    const ok = available.includes(active());
    el('applyRow').hidden = !ok;
    field.disabled = busy || !available.length;
    el('detect').disabled = busy;
    el('test').disabled = busy || !ok;
    for (const id of ['usePage', 'useVideo', 'useBoth']) el(id).disabled = busy || !ok;
  }
  async function detect(refresh = false) {
    controls(true);
    feedback('正在检查这台电脑…');
    try {
      const r = await chrome.runtime.sendMessage({ type: 'discover', refresh });
      if (!r || r.error) throw Error(r?.error || '未连接本机程序');
      const states = {
        chatgpt: '已登录 ChatGPT，手动精译时使用此账号。',
        ready: '已连接，手动精译时可用。',
        apiKey: '已配置 API 密钥，手动精译可能产生 API 费用。',
        missing: '未找到 Codex 命令行程序。',
        signedOut: '已找到 Codex，请先登录。',
        unknown: '暂时无法确认登录，请重新检测。',
      };
      el('codexStatus').textContent = states[r.codex] || '暂时无法确认登录状态';
      available = r.models || [];
      field.replaceChildren(...available.map((m) => new Option(provider(m) + ' · ' + modelName(m), m)));
      el('modelRow').hidden = !available.length;
      if (!available.length) {
        feedback(
          r.studio || r.ollama
            ? '服务已连接。请安装 Ollama 文本模型或在 LM Studio 中加载模型。'
            : '请启动 Ollama 或 LM Studio 本地服务后重新检测。',
        );
        return;
      }
      const c = current();
      field.value = preferred(available, c.model);
      const missing = c.model && !available.includes(c.model);
      feedback(
        missing
          ? '原模型当前不可用。请选择新模型并指定用途。'
          : '发现 ' +
              available.length +
              ' 个本机模型，已选中 ' +
              modelName(active()) +
              '。可直接试译或选择用途。',
      );
    } catch (e) {
      available = [];
      el('modelRow').hidden = true;
      el('codexStatus').textContent = e.message + '。可继续使用 Chrome 本地翻译。';
      el('bridgeHelp').open = true;
      feedback('需要本机连接程序，见下方安装说明。');
    } finally {
      controls();
    }
  }
  async function apply(where) {
    const model = active();
    if (!available.includes(model)) return;
    const patch = { model };
    if (where !== 'video') patch.localEngine = 'ollama';
    if (where !== 'page') patch.videoEngine = 'ollama';
    await commit(patch);
    if (Object.entries(patch).every(([k, v]) => current()[k] === v))
      feedback(
        '已将 ' +
          modelName(model) +
          ' 用于' +
          { page: '网页', video: '字幕', both: '网页和字幕' }[where] +
          '。',
      );
    controls();
  }
  async function test() {
    const model = active(),
      now = performance.now();
    controls(true);
    feedback('正在用 ' + model + ' 试译，首次加载可能需要几秒…');
    try {
      const r = await chrome.runtime.sendMessage({ type: 'probe', model });
      if (!r?.translation) throw Error(r?.error || '模型没有返回译文');
      feedback(
        'A short walk takes us to the river.  →  ' +
          r.translation +
          '  ·  ' +
          ((performance.now() - now) / 1000).toFixed(1) +
          ' 秒',
      );
    } catch (e) {
      feedback(e.message, true);
    } finally {
      controls();
    }
  }
  async function languagePack(code, install = false) {
    const b = el(code),
      title = packs[code],
      pair = { sourceLanguage: code, targetLanguage: 'zh' };
    b.disabled = true;
    try {
      if (!globalThis.Translator) throw Error();
      if (install) {
        b.textContent = '准备' + title + '…';
        const model = await Translator.create({
          ...pair,
          monitor: (m) =>
            m.addEventListener('downloadprogress', (e) => {
              b.textContent = title + ' ' + Math.round(e.loaded * 100) + '%';
            }),
        });
        model.destroy();
      }
      const state = await Translator.availability(pair);
      b.disabled = state === 'unavailable' || state === 'available';
      b.textContent =
        state === 'available'
          ? title + '已就绪'
          : state === 'unavailable'
            ? title + '不可用'
            : '下载' + title;
      b.onclick = () => languagePack(code, true);
    } catch {
      b.textContent = install ? '重试' + title : title + '不可用';
      b.disabled = !install;
      if (install) saved('语言包未就绪，请检查 Chrome 或网络', true);
    }
  }

  field.onchange = () => {
    controls();
    feedback('选择用途即可应用 ' + modelName(active()) + '。');
  };
  el('detect').onclick = () => detect(true);
  el('usePage').onclick = () => apply('page');
  el('useVideo').onclick = () => apply('video');
  el('useBoth').onclick = () => apply('both');
  detect();
  el('test').onclick = test;
  for (const code of Object.keys(packs)) languagePack(code);
  return feedback;
}
