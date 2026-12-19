const base = Object.freeze({
  localEngine: 'chrome',
  model: '',
  display: 'dual',
  videoEngine: 'hybrid',
  videoMode: 'follow',
  videoAuto: false,
  videoEnabled: true,
  sourceFirst: false,
  zhSize: 22,
  srcSize: 16,
  zhColor: '#ffffff',
  srcColor: '#e0e5e4',
  background: '#080e13',
  opacity: 78,
  offset: 11,
});
const choices = {
  localEngine: ['chrome', 'ollama'],
  display: ['dual', 'zh'],
  videoEngine: ['hybrid', 'follow', 'chrome', 'ollama'],
  videoMode: ['follow', 'dual', 'zh'],
};
const ranges = { zhSize: [14, 42], srcSize: [11, 32], opacity: [0, 100], offset: [4, 38] };
function normalize(input) {
  const c = { ...base };
  for (const key of Object.keys(c)) {
    const val = input?.[key];
    if (choices[key]) {
      if (choices[key].includes(val)) c[key] = val;
    } else if (ranges[key]) {
      const [a, b] = ranges[key];
      if (Number.isFinite(val)) c[key] = Math.max(a, Math.min(b, Math.round(val)));
    } else if (typeof c[key] === 'boolean') {
      if (typeof val === 'boolean') c[key] = val;
    } else if (key === 'model') {
      if (typeof val === 'string' && val.length < 150) c[key] = val;
    } else if (typeof val === 'string' && /^#[a-f0-9]{6}$/i.test(val)) c[key] = val;
  }
  return c;
}
const read = async () => normalize((await chrome.storage.local.get('hjConfig')).hjConfig);
const engine = (c) => (c.videoEngine === 'follow' ? c.localEngine : c.videoEngine);
const mode = (c) => (c.videoMode === 'follow' ? c.display : c.videoMode);

export function readingStyle(saved) {
  return saved.readingStyle || (saved.quiet ? 'soft' : 'native');
}
export { base, normalize, read, engine, mode };
