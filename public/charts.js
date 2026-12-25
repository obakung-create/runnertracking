import { ticks, shortDate, longDate } from './stats.js';

/** สร้าง element; ข้อความใส่เป็น text node เสมอ จึงปลอดภัยกับชื่อที่ผู้ใช้กรอก */
export function h(tag, attrs = {}, ...kids) {
  const svg = ['svg', 'g', 'path', 'line', 'circle', 'text', 'rect'].includes(tag);
  const el = svg ? document.createElementNS('http://www.w3.org/2000/svg', tag) : document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat().filter((x) => x != null && x !== false));
  return el;
}
export const swatch = (slot) => h('span', { class: 'swatch', style: `background:var(--series-${slot})`, 'aria-hidden': 'true' });

/** series: [{ name, slot, values }] */
export function cumulativeChart(series, days, width) {
  const H = 280;
  const small = width < 560;
  const showEnds = series.length <= 4 && !small;
  const M = { t: 14, r: showEnds ? 130 : 14, b: 28, l: 40 };
  const w = width - M.l - M.r;
  const ih = H - M.t - M.b;
  const yt = ticks(0, Math.max(5, ...series.flatMap((s) => s.values)));
  const top = yt.at(-1);
  const x = (i) => M.l + (days.length > 1 ? (i / (days.length - 1)) * w : w / 2);
  const y = (v) => M.t + ih - (v / top) * ih;

  const svg = h('svg', { viewBox: `0 0 ${width} ${H}`, width, height: H, role: 'img',
    'aria-label': `ระยะสะสม ${series.map((s) => `${s.name} ${(s.values.at(-1) ?? 0).toFixed(1)} กม.`).join(', ')}` });
  for (const t of yt) {
    svg.append(h('line', { x1: M.l, x2: M.l + w, y1: y(t), y2: y(t), class: t ? 'grid' : 'axis' }),
      h('text', { x: M.l - 8, y: y(t) + 4, 'text-anchor': 'end', class: 'tick' }, String(t)));
  }
  const step = Math.ceil((days.length - 1) / (small ? 3 : 6)) || 1;
  days.forEach((d, i) => {
    if (i % step === 0) svg.append(h('text', { x: x(i), y: H - 8, class: 'tick', 'text-anchor': i === 0 ? 'start' : i > days.length - 2 ? 'end' : 'middle' }, shortDate(d)));
  });

  for (const s of series) {
    if (!s.values.length) continue;
    const last = s.values.length - 1;
    svg.append(
      h('path', { d: s.values.map((v, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(''), class: 'line', style: `stroke:var(--series-${s.slot})` }),
      h('circle', { cx: x(last), cy: y(s.values[last]), r: 4.5, class: 'dot', style: `fill:var(--series-${s.slot})` }));
  }
  if (showEnds) {
    // ดันป้ายปลายเส้นไม่ให้ทับกัน
    const ends = series.filter((s) => s.values.length).map((s) => ({ s, i: s.values.length - 1, y: y(s.values.at(-1)) })).sort((a, b) => a.y - b.y);
    ends.forEach((e, i) => { if (i) e.y = Math.max(e.y, ends[i - 1].y + 17); });
    for (let i = ends.length - 1, max = M.t + ih; i >= 0; i--, max -= 17) ends[i].y = Math.min(ends[i].y, max);
    for (const e of ends) svg.append(h('text', { x: x(e.i) + 11, y: e.y + 4, class: 'end' }, e.s.name.length > 14 ? `${e.s.name.slice(0, 13)}…` : e.s.name));
  }

  const cross = h('line', { y1: M.t, y2: M.t + ih, class: 'cross', visibility: 'hidden' });
  const tip = h('div', { class: 'tip', hidden: true });
  svg.append(cross);
  const box = h('div', { class: 'plot', tabindex: '0', role: 'group', 'aria-label': 'กราฟระยะสะสม ใช้ลูกศรซ้ายขวาเลื่อนดูรายวัน' }, svg, tip);
  const lastDay = Math.max(0, ...series.map((s) => s.values.length - 1));
  let at = lastDay;
  const show = (i) => {
    at = Math.max(0, Math.min(lastDay, i));
    cross.setAttribute('x1', x(at)); cross.setAttribute('x2', x(at)); cross.setAttribute('visibility', 'visible');
    tip.replaceChildren(h('b', {}, longDate(days[at])), ...[...series].sort((a, b) => b.values[at] - a.values[at])
      .map((s) => h('div', {}, swatch(s.slot), h('span', {}, s.name), h('strong', {}, `${s.values[at].toFixed(1)} กม.`))));
    tip.hidden = false;
    const tw = tip.offsetWidth;
    tip.style.left = `${x(at) + 12 + tw > width ? Math.max(0, x(at) - tw - 12) : x(at) + 12}px`;
  };
  const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); };
  box.addEventListener('pointermove', (e) => show(Math.round(((e.clientX - box.getBoundingClientRect().left - M.l) / w) * (days.length - 1))));
  box.addEventListener('pointerleave', hide);
  box.addEventListener('focus', () => { if (box.matches(':focus-visible')) show(at); });
  box.addEventListener('blur', hide);
  box.addEventListener('keydown', (e) => {
    const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (d) { e.preventDefault(); show(at + d); }
  });
  return box;
}

/** rows: [{ name, slot, value, label }] ความยาวแท่งเริ่มจากศูนย์ */
export function barRows(rows) {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return h('div', { class: 'rows' }, rows.map((r) => h('div', { class: 'row' },
    h('span', { class: 'row-name' }, r.name),
    h('span', { class: 'lane' }, h('span', { class: 'bar', style: `width:${(r.value / max) * 100}%;background:var(--series-${r.slot})` })),
    h('span', { class: 'row-value' }, r.label))));
}

/** แถบคือช่วงต่ำสุด–สูงสุดของแต่ละครั้ง จุดคือค่าเฉลี่ย; row: { name, slot, avg, min, max } */
export function rangeRows(rows, { unit, digits = 0, pad = 3 }) {
  const has = rows.filter((r) => r.avg);
  if (!has.length) return h('p', { class: 'empty' }, 'ไม่มีข้อมูล HR ในช่วงนี้');
  const t = ticks(Math.max(0, Math.min(...has.map((r) => r.min)) - pad), Math.max(...has.map((r) => r.max)) + pad, 4);
  const pos = (v) => ((v - t[0]) / (t.at(-1) - t[0])) * 100;
  const f = (v) => v.toFixed(digits);
  return h('div', { class: 'rows' },
    rows.map((r) => h('div', { class: 'row', title: r.avg ? `${r.name}: เฉลี่ย ${f(r.avg)} ช่วง ${f(r.min)}–${f(r.max)} ${unit}` : null },
      h('span', { class: 'row-name' }, r.name),
      h('span', { class: 'scale' }, t.map((v) => h('i', { style: `left:${pos(v)}%` })),
        r.avg && [h('span', { class: 'hr-range', style: `left:${pos(r.min)}%;width:${pos(r.max) - pos(r.min)}%;background:var(--series-${r.slot})` }),
          h('span', { class: 'hr-dot', style: `left:${pos(r.avg)}%;background:var(--series-${r.slot})` })]),
      h('span', { class: 'row-value' }, r.avg ? f(r.avg) : 'ไม่มี'))),
    h('div', { class: 'row scale-row', 'aria-hidden': 'true' }, h('span', { class: 'row-name' }),
      h('span', { class: 'scale' }, t.map((v) => h('span', { class: 'scale-tick', style: `left:${pos(v)}%` }, String(v)))), h('span', { class: 'row-value' }, unit)));
}
