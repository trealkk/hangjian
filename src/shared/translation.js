function request(name, data, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(Error('已停止'));
    const port = chrome.runtime.connect({ name });
    let done = false;
    const finish = (err, val) => {
      if (done) return;
      done = true;
      signal?.removeEventListener('abort', abort);
      try {
        port.disconnect();
      } catch {}
      if (err) reject(Error(err));
      else resolve(val);
    };
    const abort = () => finish('已停止');
    signal?.addEventListener('abort', abort, { once: true });
    port.onMessage.addListener((r) => finish(r?.error, r));
    port.onDisconnect.addListener(() => {
      void chrome.runtime.lastError;
      finish('无法连接本机程序');
    });
    try {
      port.postMessage(data);
    } catch {
      finish('无法发送翻译请求');
    }
  });
}
async function translateBatch(texts, signal, video = false) {
  const result = await request(video ? 'hj-subtitles' : 'hj-translate', { texts }, signal);
  const values = result?.translations;
  if (
    !Array.isArray(values) ||
    values.length !== texts.length ||
    values.some((t) => typeof t !== 'string' || !t.trim())
  )
    throw Error('精译结果不完整，请重试');
  return values;
}

export const translateArticle = (texts, signal) => translateBatch(texts, signal);
export const translateCaptions = (texts, signal) => translateBatch(texts, signal, true);

export async function translateLocal(model, text, signal) {
  const result = await request('hj-model', { model, text }, signal);
  const translation = result?.translation;
  if (typeof translation !== 'string' || !translation.trim()) throw Error('本机模型没有返回译文');
  return translation.trim();
}

export function remember(map, key, result) {
  if (typeof result !== 'string' || !result.trim()) return;
  let evicted;
  if (map.size >= 800 && !map.has(key)) {
    evicted = map.keys().next().value;
    map.delete(evicted);
  }
  map.set(key, result.trim());
  return evicted;
}

export const needsGesture = (err) =>
  err.name === 'NotAllowedError' || /activation|gesture|interaction/i.test(err.message);

export async function createTranslator(lang, signal, { installedOnly = false, preparing, progress } = {}) {
  const pair = { sourceLanguage: lang, targetLanguage: 'zh' };
  const state = await Translator.availability(pair);
  signal.throwIfAborted();
  if (state !== 'available') {
    if (installedOnly) return null;
    if (state === 'unavailable') throw Error('本地翻译不可用');
    preparing?.();
  }
  const translator = await Translator.create({
    ...pair,
    signal,
    monitor(m) {
      if (progress) m.addEventListener('downloadprogress', (e) => progress(e.loaded), { signal });
    },
  });
  if (signal.aborted) {
    translator.destroy();
    signal.throwIfAborted();
  }
  return translator;
}
