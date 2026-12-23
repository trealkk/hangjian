import { parseTerms } from '../shared/glossary.js';
const el = (id) => document.getElementById(id);
export function initTerms(raw, saved) {
  const list = el('termList'),
    status = el('termStatus');
  let previous = typeof raw === 'string' ? raw : '';
  function show(message, err = false) {
    status.textContent = message;
    status.classList.toggle('error', err);
    el('termCount').textContent = list.value.split(/\r?\n/).filter((line) => line.trim()).length + ' / 300';
    el('saveTerms').disabled = el('undoTerms').disabled = list.value === previous;
  }
  const reset = () => {
    list.value = previous;
    show('');
  };
  reset();
  list.oninput = () => show('修改尚未保存');
  el('undoTerms').onclick = reset;
  async function save(value) {
    try {
      const entries = parseTerms(value);
      const result = entries
        .map(
          ({ term, zh, note, sensitive }) =>
            (sensitive ? '!' : '') + [term, zh, note].filter(Boolean).join(' => '),
        )
        .join('\n');
      await chrome.storage.local.set({ hjTerms: result });
      previous = result;
      reset();
      saved();
      show('已保存。已开启的网页用本地引擎更新，视频从下一条字幕生效。');
      return true;
    } catch (e) {
      show(e.message, true);
      return false;
    }
  }
  el('saveTerms').onclick = () => save(list.value);
  el('entry').onsubmit = async (e) => {
    e.preventDefault();
    const fields = ['termFrom', 'termTo', 'termNote'].map((k) => el(k).value.trim());
    if (fields.some((s) => /\t|=>/.test(s)) || !fields[0] || !fields[1] || fields[0].startsWith('!'))
      return show('请填写原词和译名，分隔符只能用于批量编辑。', true);
    const line = (el('caseSensitive').checked ? '!' : '') + fields.filter(Boolean).join(' => ');
    if (await save([list.value, line].filter(Boolean).join('\n'))) {
      el('entry').reset();
      el('termFrom').focus();
    }
  };
}
