import { frame, set } from './dom.js';
// Compare cards only within a common row. Never resize or reposition the images.
// All temporary styles live on our translations, so removing them restores the page.
export function createCardRows() {
  const groups = new Map(),
    dirty = new Set();
  let scheduled = false;
  function invalidate(group) {
    dirty.add(group);
    if (!scheduled) {
      scheduled = true;
      frame(layout);
    }
  }
  const resize =
    globalThis.ResizeObserver &&
    new ResizeObserver((entries) => {
      for (const { target, contentRect } of entries) {
        const group = groups.get(target);
        if (group && group.width !== contentRect.width) {
          group.width = contentRect.width;
          invalidate(group);
        }
      }
    });
  function track(el, record) {
    if (record.block || record.outside || record.text.length > 96) return;
    const head = el.closest('header,.card-meta,.card__meta,[data-slot=metadata]');
    const card = head?.parentElement;
    if (!card?.matches('article,li,[role=listitem],.card,[data-slot=card]')) return;
    const next = head.nextElementSibling;
    const media = next?.matches('img,picture') ? next : next?.querySelector('img,picture');
    if (!media) return;
    const wrapper = card.parentElement;
    const parent = wrapper?.matches('li,[role=listitem]') ? wrapper.parentElement : wrapper;
    if (!parent) return;
    let group = groups.get(parent);
    if (!group) {
      group = { parent, items: new Set() };
      groups.set(parent, group);
      resize?.observe(parent);
    }
    record.card = { group, head, media };
    group.items.add(record);
    invalidate(group);
  }
  function remove(record) {
    if (!record.card) return;
    const { group } = record.card;
    group.items.delete(record);
    if (!group.items.size) {
      groups.delete(group.parent);
      resize?.unobserve(group.parent);
      dirty.delete(group);
    } else invalidate(group);
  }
  function layout() {
    scheduled = false;
    if (!dirty.size) return;
    const changed = [...dirty];
    dirty.clear();
    const rows = [];
    for (const group of changed)
      for (const r of group.items) {
        if (r.stacked) {
          set(r.host, { display: 'inline', 'margin-inline-start': '.42em', 'padding-block-end': '0' });
          r.stacked = false;
        }
      }
    for (const group of changed) {
      const lanes = [];
      for (const r of group.items) {
        if (!r.host.isConnected || !r.card.media.isConnected) continue;
        const head = r.card.head.getBoundingClientRect(),
          image = r.card.media.getBoundingClientRect();
        if (!head.width || image.width < 90 || image.top < head.top) continue;
        let row = lanes.find((a) => Math.abs(a[0].y - head.top) < 2);
        if (!row) {
          row = [];
          lanes.push(row);
        }
        if (!row.some((a) => a.r.card.head === r.card.head)) row.push({ r, y: head.top, top: image.top });
      }
      for (const row of lanes) {
        if (row.length < 2 || !row.some((a) => Math.abs(a.top - row[0].top) > 1)) continue;
        rows.push(row);
      }
    }
    for (const row of rows)
      for (const { r } of row) {
        r.stacked = true;
        set(r.host, { display: 'block', 'margin-inline-start': '0' });
      }
    // A long source or translation can still take an extra line in narrower columns.
    for (const row of rows) for (const a of row) a.top = a.r.card.media.getBoundingClientRect().top;
    for (const row of rows) {
      const target = Math.max(...row.map((a) => a.top));
      for (const { r, top } of row)
        if (target - top > 1 && target - top < 100)
          set(r.host, { 'padding-block-end': target - top + 'px' });
    }
  }
  const refresh = () => {
    for (const group of groups.values()) invalidate(group);
  };
  addEventListener('resize', refresh);
  document.fonts?.addEventListener?.('loadingdone', refresh);
  return { track, remove, refresh, layout, invalidate };
}
