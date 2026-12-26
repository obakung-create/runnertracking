import { ticks, shortDate, monthShort } from './stats.js';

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

/** ตำแหน่งป้ายแกนเวลา: keys เป็นวันที่ หรือเดือน "YYYY-MM" */
function timeTicks(keys, small) {
  const monthly = keys[0]?.length === 7;
  if (monthly || keys.length > 92) {
    const at = keys.map((k, i) => [i, monthShort(k), k]).filter(([, , k]) => monthly || k.endsWith('-01'));
    const step = Math.ceil(at.length / (small ? 6 : 12));
    return at.filter((_, i) => i % step === 0);
  }
  const step = Math.ceil((keys.length - 1) / (small ? 3 : 6)) || 1;
  return keys.map((k, i) => [i, shortDate(k)]).filter(([i]) => i % step === 0);
}

/**
 * กราฟเส้น series: [{ name, slot, values }] ค่า null คือไม่มีข้อมูล เส้นจะเชื่อมข้ามไป
 * keys: วันที่ของแต่ละตำแหน่ง, title(key): หัวข้อใน tooltip, zero: แกนเริ่มที่ศูนย์, dots: แสดงจุดทุกค่า
 */
export function lineChart(series, { keys, width, label, title, format, zero = false, dots = false }) {
  const H = 280;
  const small = width < 560;
  const showEnds = series.length <= 4 && !small;
  const M = { t: 14, r: showEnds ? 130 : 14, b: 28, l: 44 };
  const w = width - M.l - M.r;
  const ih = H - M.t - M.b;
  const all = series.flatMap((s) => s.values).filter((v) => v != null);
  const yt = zero ? ticks(0, Math.max(5, ...all)) : ticks(Math.min(...all) - 0.3, Math.max(...all) + 0.3);
  const x = (i) => M.l + (keys.length > 1 ? (i / (keys.length - 1)) * w : w / 2);
  const y = (v) => M.t + ih - ((v - yt[0]) / (yt.at(-1) - yt[0])) * ih;
  const points = (s) => s.values.map((v, i) => [i, v]).filter(([, v]) => v != null);
  const drawn = series.filter((s) => points(s).length);

  const svg = h('svg', { viewBox: `0 0 ${width} ${H}`, width, height: H, role: 'img',
    'aria-label': `${label} ล่าสุด ${drawn.map((s) => `${s.name} ${format(points(s).at(-1)[1])}`).join(', ')}` });
  yt.forEach((t, i) => svg.append(h('line', { x1: M.l, x2: M.l + w, y1: y(t), y2: y(t), class: i ? 'grid' : 'axis' }),
    h('text', { x: M.l - 8, y: y(t) + 4, 'text-anchor': 'end', class: 'tick' }, t.toLocaleString('en-US'))));
  for (const [i, text] of timeTicks(keys, small)) {
    svg.append(h('text', { x: x(i), y: H - 8, class: 'tick', 'text-anchor': keys.length === 1 ? 'middle' : x(i) < M.l + 15 ? 'start' : x(i) > M.l + w - 15 ? 'end' : 'middle' }, text));
  }

  for (const s of drawn) {
    const pts = points(s);
    svg.append(h('path', { d: pts.map(([i, v], n) => `${n ? 'L' : 'M'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(''), class: 'line', style: `stroke:var(--series-${s.slot})` }));
    for (const [i, v] of dots && (pts.length === 1 || w / (keys.length - 1) >= 18) ? pts : pts.slice(-1)) svg.append(h('circle', { cx: x(i), cy: y(v), r: 4.5, class: 'dot', style: `fill:var(--series-${s.slot})` }));
  }
  if (showEnds) {
    // ดันป้ายปลายเส้นไม่ให้ทับกัน
    const ends = drawn.map((s) => { const [i, v] = points(s).at(-1); return { s, i, y: y(v) }; }).sort((a, b) => a.y - b.y);
    ends.forEach((e, i) => { if (i) e.y = Math.max(e.y, ends[i - 1].y + 17); });
    for (let i = ends.length - 1, max = M.t + ih; i >= 0; i--, max -= 17) ends[i].y = Math.min(ends[i].y, max);
    const right = Math.max(...ends.map((e) => x(e.i)));
    for (const e of ends) svg.append(h('text', { x: right + 11, y: e.y + 4, class: 'end' }, e.s.name.length > 14 ? `${e.s.name.slice(0, 13)}…` : e.s.name));
  }

  const cross = h('line', { y1: M.t, y2: M.t + ih, class: 'cross', visibility: 'hidden' });
  const tip = h('div', { class: 'tip', hidden: true });
  svg.append(cross);
  const box = h('div', { class: 'plot', tabindex: '0', role: 'group', 'aria-label': `${label} ใช้ลูกศรซ้ายขวาเลื่อนดูทีละช่วง` }, svg, tip);
  // เลื่อนได้เฉพาะตำแหน่งที่มีข้อมูล
  const stops = keys.map((_, i) => i).filter((i) => drawn.some((s) => s.values[i] != null));
  let at = stops.length - 1;
  const show = (n) => {
    at = Math.max(0, Math.min(stops.length - 1, n));
    const i = stops[at];
    cross.setAttribute('x1', x(i)); cross.setAttribute('x2', x(i)); cross.setAttribute('visibility', 'visible');
    tip.replaceChildren(h('b', {}, title(keys[i])), ...drawn.filter((s) => s.values[i] != null).sort((a, b) => b.values[i] - a.values[i])
      .map((s) => h('div', {}, swatch(s.slot), h('span', {}, s.name), h('strong', {}, format(s.values[i])))));
    tip.hidden = false;
    const tw = tip.offsetWidth;
    tip.style.left = `${x(i) + 12 + tw > width ? Math.max(0, x(i) - tw - 12) : x(i) + 12}px`;
  };
  const hide = () => { tip.hidden = true; cross.setAttribute('visibility', 'hidden'); };
  const near = (e) => {
    const target = ((e.clientX - box.getBoundingClientRect().left - M.l) / w) * (keys.length - 1);
    show(stops.reduce((best, i, n) => (Math.abs(i - target) < Math.abs(stops[best] - target) ? n : best), 0));
  };
  box.addEventListener('pointermove', near);
  box.addEventListener('pointerdown', near);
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
export function rangeRows(rows, { unit, digits = 0, pad = 3, showRange = false }) {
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
      h('span', { class: 'row-value' }, r.avg ? f(r.avg) : 'ไม่มี'),
      showRange && r.avg && h('span', { class: 'row-range' }, 'ต่ำสุด ', h('b', {}, f(r.min)), ' · สูงสุด ', h('b', {}, f(r.max))))),
    h('div', { class: 'row scale-row', 'aria-hidden': 'true' }, h('span', { class: 'row-name' }),
      h('span', { class: 'scale' }, t.map((v) => h('span', { class: 'scale-tick', style: `left:${pos(v)}%` }, String(v)))), h('span', { class: 'row-value' }, unit)));
}
