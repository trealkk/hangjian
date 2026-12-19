const frame = globalThis.requestAnimationFrame?.bind(globalThis) || ((f) => setTimeout(f, 5));
const yieldUI = () => globalThis.scheduler?.yield?.() || new Promise((resolve) => setTimeout(resolve, 0));
const set = (el, props) => {
  for (const [key, val] of Object.entries(props)) el.style.setProperty(key, val, 'important');
};
export { frame, yieldUI, set };
