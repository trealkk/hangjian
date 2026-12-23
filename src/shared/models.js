export const provider = (name) => (name?.startsWith('lmstudio:') ? 'LM Studio' : 'Ollama');
export const modelName = (name) => name?.replace(/^lmstudio:/, '') || '';
export const codexReady = (value) => ['ready', 'chatgpt', 'apiKey'].includes(value);
export function preferred(models, saved) {
  if (models.includes(saved)) return saved;
  return (
    models.find((m) => /qwen.*(?:translat|mt[-:])/i.test(m)) ||
    models.find((m) => /qwen/i.test(m) && !/coder|vision|vl[-:]/i.test(m)) ||
    models[0] ||
    ''
  );
}
