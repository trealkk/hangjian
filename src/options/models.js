const el = (id) => document.getElementById(id);
const packs = { en: '英文', ja: '日文' };
export function initModels(current, saved) {
  function feedback(message, err = false) {
    const node = el('modelStatus');
    node.hidden = false;
    node.textContent = message;
    node.classList.toggle('error', err);
  }
  async function detect() {
    el('detect').disabled = true;
    feedback('正在连接本机 Ollama…');
    try {
      const r = await chrome.runtime.sendMessage({ type: 'probe' });
      if (r.error) throw Error(r.error);
      if (!r.models?.length) throw Error('已连接 Ollama，请先在应用内安装本地模型。');
      const field = el('model');
      field.replaceChildren(new Option('选择已安装模型', ''), ...r.models.map((m) => new Option(m, m)));
      field.options[0].disabled = true;
      const c = current();
      if (!r.models.includes(c.model) && (c.localEngine === 'ollama' || c.videoEngine === 'ollama')) {
        feedback('之前的模型已不可用，请选择其他已安装模型。', true);
      } else feedback('已发现 ' + r.models.length + ' 个模型。选中后可试译，网页与视频各自选择是否使用。');
      field.value = c.model;
      el('modelRow').hidden = false;
    } catch (e) {
      feedback(e.message, true);
    } finally {
      el('detect').disabled = false;
    }
  }
  async function test() {
    const model = current().model,
      now = performance.now();
    el('test').disabled = el('model').disabled = true;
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
      el('test').disabled = !current().model;
      el('model').disabled = false;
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

  el('detect').onclick = detect;
  el('test').onclick = test;
  for (const code of Object.keys(packs)) languagePack(code);
  return feedback;
}
