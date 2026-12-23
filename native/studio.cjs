'use strict';
const request = require('./loopback.cjs').request.bind(null, 1234);
const prefix = 'lmstudio:';
function loaded(data) {
  return (data?.models || [])
    .filter((m) => m.type === 'llm' && m.size_bytes > 1000000 && !m.remote_host && !m.remote_model)
    .flatMap((m) => m.loaded_instances || [])
    .map((m) => m.id)
    .filter((id) => typeof id === 'string' && /^[\w./:-]{1,135}$/.test(id) && !/cloud|remote/i.test(id))
    .map((id) => prefix + id);
}
async function handle(msg, signal, send = request) {
  let models;
  try {
    models = loaded(await send('/api/v1/models', null, signal, 1800));
  } catch {
    return { error: '请在 LM Studio 启动本地服务' };
  }
  if (msg.op === 'models') return { models };
  if (
    msg.op !== 'local' ||
    !models.includes(msg.model) ||
    typeof msg.text !== 'string' ||
    !msg.text.trim() ||
    msg.text.length > 3200
  )
    return { error: '请检查本机模型是否已加载' };
  const { messages, options } = require('./ollama.cjs').build('chat', msg.text)[1];
  try {
    const data = await send(
      '/v1/chat/completions',
      {
        model: msg.model.slice(prefix.length),
        messages,
        temperature: 0,
        stream: false,
        max_tokens: options.num_predict,
      },
      signal,
    );
    const first = data?.choices?.[0],
      text = first?.message?.content;
    if (
      first?.finish_reason !== 'stop' ||
      typeof text !== 'string' ||
      !text.trim() ||
      text.length > 12000 ||
      /<\/?think>/i.test(text)
    )
      return { error: '本机模型没有返回完整译文' };
    return { translation: text.trim().replace(/^"([^"]+)"$/, '$1') };
  } catch {
    return { error: 'LM Studio 未响应，请改用 Chrome' };
  }
}
module.exports = { loaded, handle };
