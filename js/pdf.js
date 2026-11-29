// A tiny PDF writer (Helvetica, lines, boxes, text) — enough for printable seating charts,
// with no outside library. Coordinates are points from the top-left corner.
const WIN = { 8217: 0x92, 8216: 0x91, 8220: 0x93, 8221: 0x94, 8211: 0x96, 8212: 0x97, 8226: 0x95, 8230: 0x85, 8364: 0x80 };
const enc = s => Array.from(String(s ?? '')).map(ch => {
  const c = ch.codePointAt(0);
  let b = c < 128 ? c : (c >= 160 && c < 256 ? c : (WIN[c] || 63));
  const o = String.fromCharCode(b);
  return o === '\\' || o === '(' || o === ')' ? '\\' + o : o;
}).join('');
const n = v => (Math.round(v * 100) / 100).toString();

let ctx = null;
function measure(str, size, bold) {
  try {
    if (!ctx && typeof document !== 'undefined') ctx = document.createElement('canvas').getContext('2d');
    if (ctx) { ctx.font = `${bold ? 'bold ' : ''}${size}px Helvetica, Arial, sans-serif`; return ctx.measureText(str).width; }
  } catch (e) {}
  return String(str).length * size * (bold ? .56 : .52);
}

export class Pdf {
  constructor(w = 792, h = 612) { this.w = w; this.h = h; this.pages = []; this.page(); }
  page() { this.cur = []; this.pages.push(this.cur); return this; }
  Y(y) { return this.h - y; }
  color(c, stroke) { const [r, g, b] = c || [0, 0, 0]; return `${n(r)} ${n(g)} ${n(b)} ${stroke ? 'RG' : 'rg'}`; }
  rect(x, y, w, h, o = {}) {
    const ops = ['q', `${n(o.lw ?? .8)} w`];
    if (o.dash) ops.push('[3 2] 0 d');
    if (o.fill) ops.push(this.color(o.fill));
    if (o.stroke !== false) ops.push(this.color(o.stroke || [0, 0, 0], true));
    ops.push(`${n(x)} ${n(this.Y(y + h))} ${n(w)} ${n(h)} re`, o.fill && o.stroke !== false ? 'B' : o.fill ? 'f' : 'S', 'Q');
    this.cur.push(ops.join('\n'));
  }
  poly(pts, o = {}) {
    const ops = ['q', `${n(o.lw ?? .8)} w`];
    if (o.dash) ops.push('[3 2] 0 d');
    if (o.fill) ops.push(this.color(o.fill));
    ops.push(this.color(o.stroke || [0, 0, 0], true));
    pts.forEach(([x, y], i) => ops.push(`${n(x)} ${n(this.Y(y))} ${i ? 'l' : 'm'}`));
    ops.push('h', o.fill ? 'B' : 'S', 'Q');
    this.cur.push(ops.join('\n'));
  }
  line(x1, y1, x2, y2, o = {}) {
    this.cur.push(['q', `${n(o.lw ?? .6)} w`, this.color(o.stroke || [0, 0, 0], true), `${n(x1)} ${n(this.Y(y1))} m ${n(x2)} ${n(this.Y(y2))} l S`, 'Q'].join('\n'));
  }
  width(str, size = 10, bold = false) { return measure(str, size, bold); }
  text(str, x, y, o = {}) {
    const size = o.size || 10, bold = !!o.bold;
    let s = String(str ?? '');
    if (o.maxWidth) { while (s.length > 1 && this.width(s, size, bold) > o.maxWidth) s = s.slice(0, -2) + '…'; }
    const w = this.width(s, size, bold);
    const tx = o.align === 'center' ? x - w / 2 : o.align === 'right' ? x - w : x;
    this.cur.push(['q', this.color(o.color || [0, 0, 0]), 'BT', `/${bold ? 'F2' : 'F1'} ${n(size)} Tf`, `${n(tx)} ${n(this.Y(y))} Td`, `(${enc(s)}) Tj`, 'ET', 'Q'].join('\n'));
  }
  bytes() {
    const objs = [];
    const add = s => { objs.push(s); return objs.length; };
    add('<< /Type /Catalog /Pages 2 0 R >>');
    add('PAGES');
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>');
    add('<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>');
    const kids = [];
    this.pages.forEach(ops => {
      const body = ops.join('\n');
      const c = add(`<< /Length ${body.length} >>\nstream\n${body}\nendstream`);
      kids.push(add(`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${this.w} ${this.h}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${c} 0 R >>`));
    });
    objs[1] = `<< /Type /Pages /Kids [${kids.map(k => k + ' 0 R').join(' ')}] /Count ${kids.length} >>`;
    let out = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n';
    const offs = [];
    objs.forEach((o, i) => { offs.push(out.length); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
    const xref = out.length;
    out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n` + offs.map(o => String(o).padStart(10, '0') + ' 00000 n \n').join('');
    out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF`;
    const bytes = new Uint8Array(out.length);
    for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i) & 255;
    return bytes;
  }
}

// Substitute-friendly seating chart: page 1 the room with names and an absent box on each desk,
// page 2 an alphabetical class list with absent boxes and room for notes.
export function seatingPdf({ cls, room, teacher = '' }) {
  const pdf = new Pdf(792, 612);
  const M = 36;
  const studs = Object.fromEntries((cls.students || []).map(s => [s.id, s]));
  const seats = cls.seats || {};
  const deskOf = {}; Object.entries(seats).forEach(([d, s]) => deskOf[s] = d);
  const date = new Date().toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });

  pdf.text(`${cls.name || 'Class'} · Seating chart`, M, 46, { size: 20, bold: true, maxWidth: 792 - 2 * M - 190 });
  pdf.text(`${room.name || 'Room'}${teacher ? ' · ' + teacher : ''} · Front of the room is at the top`, M, 64, { size: 10, color: [.3, .3, .3] });
  pdf.text(date, 792 - M, 46, { size: 10, align: 'right', color: [.3, .3, .3] });
  pdf.text('Substitute: ____________________', 792 - M, 64, { size: 10, align: 'right' });

  const top = 80, availW = 792 - 2 * M, availH = 612 - top - 44;
  const H = room.h || 62;
  const k = Math.min(availW / 100, availH / H);
  const ox = M + (availW - 100 * k) / 2, oy = top;
  pdf.rect(ox, oy, 100 * k, H * k, { stroke: [.75, .75, .75], lw: .6 });
  const corners = it => {
    const cx = ox + (it.x + it.w / 2) * k, cy = oy + (it.y + it.h / 2) * k, a = (it.rot || 0) * Math.PI / 180;
    const hw = it.w * k / 2, hh = it.h * k / 2;
    return [[-hw, -hh], [hw, -hh], [hw, hh], [-hw, hh]].map(([x, y]) => [cx + x * Math.cos(a) - y * Math.sin(a), cy + x * Math.sin(a) + y * Math.cos(a)]);
  };
  (room.items || []).forEach(it => {
    const cx = ox + (it.x + it.w / 2) * k, cy = oy + (it.y + it.h / 2) * k;
    const pts = corners(it);
    const vertical = Math.abs((it.rot || 0) % 180) > 45;
    const boxW = (vertical ? it.h : it.w) * k;
    if (it.kind !== 'desk') {
      pdf.poly(pts, { fill: [.93, .93, .93], stroke: [.55, .55, .55], lw: .6 });
      if (it.label) pdf.text(it.label, cx, cy + 3.5, { size: 9, align: 'center', maxWidth: boxW - 6, color: [.3, .3, .3] });
      return;
    }
    const s = studs[seats[it.id]];
    pdf.poly(pts, { stroke: s ? [0, 0, 0] : [.65, .65, .65], dash: !s, lw: s ? 1 : .6 });
    const tl = pts.reduce((a, p) => (p[0] + p[1] < a[0] + a[1] ? p : a));
    pdf.text(it.label || '', tl[0] + boxW - 4, tl[1] + 9, { size: 6.5, align: 'right', color: [.45, .45, .45] });
    if (!s) return;
    pdf.rect(tl[0] + 4, tl[1] + 4, 7, 7, { lw: .7 });
    const first = s.nick && s.nick !== s.first ? `${s.first} (${s.nick})` : (s.first || s.nick || '');
    let fs = Math.min(10.5, boxW * 0.16);
    while (fs > 5.5 && pdf.width(first, fs, true) > boxW - 6) fs -= .5;
    pdf.text(first, cx, cy + 2, { size: fs, bold: true, align: 'center', maxWidth: boxW - 4 });
    if (s.last) pdf.text(s.last, cx, cy + 2 + fs + 1, { size: Math.max(5.5, fs - 1.5), align: 'center', maxWidth: boxW - 4, color: [.25, .25, .25] });
  });
  pdf.text('Check the small box on a desk if that student is absent.', M, 612 - 22, { size: 9, color: [.35, .35, .35] });

  // page 2: class list
  pdf.page();
  pdf.text(`${cls.name || 'Class'} · Class list`, M, 46, { size: 20, bold: true });
  pdf.text(date, 792 - M, 46, { size: 10, align: 'right', color: [.3, .3, .3] });
  const list = [...(cls.students || [])].sort((a, b) => (a.last || a.first || '').localeCompare(b.last || b.first || ''));
  const colW = (792 - 2 * M - 24) / 2, rowH = 20, perCol = Math.floor((612 - 110) / rowH);
  pdf.text('Absent', M, 78, { size: 8, color: [.4, .4, .4] });
  if (list.length > perCol) pdf.text('Absent', M + colW + 24, 78, { size: 8, color: [.4, .4, .4] });
  list.forEach((s, i) => {
    const col = Math.floor(i / perCol); if (col > 1) return;
    const x = M + col * (colW + 24), y = 96 + (i % perCol) * rowH;
    pdf.rect(x + 6, y - 9, 10, 10, { lw: .7 });
    const name = [s.last, s.first].filter(Boolean).join(', ') + (s.nick && s.nick !== s.first ? `  (goes by ${s.nick})` : '');
    pdf.text(name, x + 26, y, { size: 10.5, maxWidth: colW - 90 });
    const d = (room.items || []).find(it => it.id === deskOf[s.id]);
    pdf.text(d ? `Desk ${d.label || ''}` : 'No seat', x + colW, y, { size: 9, align: 'right', color: [.4, .4, .4] });
    pdf.line(x, y + 6, x + colW, y + 6, { stroke: [.85, .85, .85], lw: .5 });
  });
  pdf.text('Notes for the teacher', M, 612 - 92, { size: 11, bold: true });
  for (let i = 0; i < 3; i++) pdf.line(M, 612 - 70 + i * 20, 792 - M, 612 - 70 + i * 20, { stroke: [.7, .7, .7], lw: .5 });
  return pdf.bytes();
}
