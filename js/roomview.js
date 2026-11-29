// Draws a room (desks + furniture) as absolutely positioned boxes in % of the room's width.
import { esc } from './util.js';

export const KINDS = {
  desk: 'Desk', board: 'Board / screen', tdesk: "Teacher's desk", door: 'Door', table: 'Table', window: 'Windows', shelf: 'Shelf / cabinet', label: 'Label'
};

export function boxStyle(it, roomH) {
  return `left:${it.x}%;top:${(it.y / roomH) * 100}%;width:${it.w}%;height:${(it.h / roomH) * 100}%;` + (it.rot ? `transform:rotate(${it.rot}deg);` : '');
}

// opts.inner(it) -> html for the item's content (already escaped). opts.cls(it) -> extra classes.
export function roomItemsHTML(room, opts = {}) {
  const H = room.h || 62;
  return (room.items || []).map(it => {
    const extra = opts.cls ? opts.cls(it) : '';
    const inner = opts.inner ? opts.inner(it) : (it.kind === 'desk' ? '' : `<span class="lbl">${esc(it.label || KINDS[it.kind] || '')}</span>`);
    const counter = it.rot ? ` style="transform:rotate(${-it.rot}deg)"` : '';
    return `<div class="it k-${it.kind}${it.skip ? ' skip' : ''} ${extra}" data-id="${esc(it.id)}" style="${boxStyle(it, H)}"><div class="itin"${Math.abs(it.rot % 180) > 45 ? counter : ''}>${inner}</div></div>`;
  }).join('');
}

// Font size for a name on a desk, in container-query width units.
export function nameSize(name, it) {
  const len = Math.max(3, (name || '').length);
  const narrow = Math.abs((it.rot || 0) % 180) > 45 ? it.h : it.w;
  return Math.min(2.4 * narrow / 9.6, narrow * 1.22 / len, 3.2).toFixed(2);
}
