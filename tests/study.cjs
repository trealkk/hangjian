const assert = require('node:assert/strict');
const { transcriptSearch } = require('../src/video/search.js');
const { createRepeat } = require('../src/video/repeat.js');

const translations = new Map();
let reads = 0;
const search = transcriptSearch((t) => {
  reads++;
  return translations.get(t) || '';
});
const rows = Array.from({ length: 5000 }, (_, i) => ({ text: 'Label ' + i }));
rows[4999].text = rows[9].text;
assert.deepEqual(search.reset(rows, '译'), []);
const initial = reads;
for (let i = 0; i < 100; i++) {
  const text = rows[i].text;
  translations.set(text, i === 9 ? '本地翻译' : '不匹配');
  search.change(text);
  search.results();
}
assert.equal(reads - initial, 100);
const hits = search.results();
assert.deepEqual(hits, [9, 4999]);
translations.set('Label 9', '准确译文');
search.change('Label 9');
assert.equal(search.results(), hits, 'retain results and focus while matches remain the same');
translations.delete('Label 9');
search.change('Label 9');
assert.deepEqual(search.results(), []);
assert.deepEqual(search.reset(rows, 'label 4998'), [4998]);
assert.deepEqual(search.reset([], ''), []);
console.log('PASS: 5000 captions, 100 updates, 100 incremental lookups; duplicate matches and evictions');

const session = {
  rows: [
    { at: 3, end: 6, text: 'Read this line' },
    { at: 5, end: 7, text: 'Next one' },
  ],
  v: Object.assign(new EventTarget(), {
    currentTime: 4,
    paused: false,
    playbackRate: 1,
    seekable: { length: 0, start: () => 0, end: () => 9 },
  }),
};
const button = {
  setAttribute(key, value) {
    this[key] = value;
  },
};
const repeat = createRepeat(session, button, () => true);
const v = session.v;
const click = () => button.onclick({ isTrusted: true });
const tick = () => v.dispatchEvent(new Event('timeupdate'));
assert(button.disabled);
v.seekable.length = 1;
repeat.refresh();
assert(!button.disabled);
button.onclick({ isTrusted: false });
assert.equal(button['aria-pressed'], 'false');
click();
v.paused = true;
v.currentTime = 4.99;
tick();
assert.equal(v.currentTime, 4.99);
v.paused = false;
tick();
assert.equal(v.currentTime, 3, 'respect overlapping cue start');
assert(repeat.seeking());
v.dispatchEvent(new Event('seeked'));
v.currentTime = 6;
assert.equal(repeat.seeking(), false);
assert.equal(button['aria-pressed'], 'false');
click();
session.ad = true;
tick();
assert.equal(button['aria-pressed'], 'false');
session.ad = false;
click();
session.rows = [];
repeat.refresh();
assert(button.disabled);
assert.equal(button['aria-pressed'], 'false');
session.rows = [{ at: 5, end: 7 }];
repeat.refresh();
click();
repeat.dispose();
v.currentTime = 7;
tick();
assert.equal(v.currentTime, 7);
console.log('PASS: repeat cue, unseekable streams, pauses, seeks, ad break, track change and cleanup');
