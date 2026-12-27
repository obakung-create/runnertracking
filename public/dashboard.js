import { iso, rangeOf, PERIODS, daysOf, summarize, efficiency, cumulative, buckets, reTrend, km, pace, duration, shortDate, longDate, monthName, parse } from './stats.js';
import { h, swatch, lineChart, barRows, rangeRows } from './charts.js';
import { demoAthletes, demoRuns } from './demo.js';

const $ = (id) => document.getElementById(id);
const demo = new URLSearchParams(location.search).has('demo');
const MAX = 8;
const today = () => iso(new Date());
const state = { athletes: [], selected: new Map(), period: 'week', month: today().slice(0, 7), year: today().slice(0, 4), results: [] };

// ---------- เก็บตัวเลือกล่าสุดไว้ในเครื่อง ----------
const PREF = demo ? 'rt-demo' : 'rt-prefs';
const loadPrefs = () => { try { return JSON.parse(localStorage.getItem(PREF)) ?? {}; } catch { return {}; } };
const savePrefs = () => { try { localStorage.setItem(PREF, JSON.stringify({ ids: [...state.selected.keys()], seen: state.athletes.map((a) => a.id), period: state.period })); } catch { /* โหมดส่วนตัว */ } };

// ---------- ข้อมูล ----------
class NeedLogin extends Error {}
async function api(path, options) {
  const res = await fetch(path, options);
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) throw new NeedLogin(data.error);
  if (!res.ok) throw new Error(data.error ?? 'โหลดข้อมูลไม่สำเร็จ');
  return data;
}
async function fetchRuns(ids, { from, to }, fresh) {
  if (demo) return ids.map((id) => ({ id, runs: demoRuns(id, from, to) }));
  return (await api(`/api/runs?ids=${ids}&from=${from}&to=${to}${fresh ? '&fresh=1' : ''}`)).results;
}

// ---------- การเลือกคน: สีผูกกับคนจนกว่าจะเอาออก ----------
function select(id) {
  if (state.selected.size >= MAX) return false;
  const used = new Set(state.selected.values());
  let slot = 1;
  while (used.has(slot)) slot++;
  state.selected.set(id, slot);
  return true;
}
const only = (id) => { const slot = state.selected.get(id) ?? 1; state.selected = new Map([[id, slot]]); reload(); };

function toggle(id) {
  if (state.selected.has(id)) state.selected.delete(id);
  else if (!select(id)) { $('status').textContent = `เปรียบเทียบได้พร้อมกันไม่เกิน ${MAX} คน`; return; }
  reload();
}

const PICKS = {
  calendar: { key: 'month', label: 'เลือกเดือน', name: monthName, values: Array.from({ length: 24 }, (_, i) => { const d = new Date(); return iso(new Date(d.getFullYear(), d.getMonth() - i, 1)).slice(0, 7); }) },
  year: { key: 'year', label: 'เลือกปี', name: (y) => `ปี ${Number(y) + 543}`, values: Array.from({ length: 6 }, (_, i) => String(new Date().getFullYear() - i)) },
};
const currentRange = () => rangeOf(state.period, state.month, today(), state.year);

function renderFilters() {
  document.querySelectorAll('[data-period]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.period === state.period)));
  const pick = PICKS[state.period];
  $('pick').hidden = !pick;
  if (pick) {
    const select = $('pick-value');
    select.setAttribute('aria-label', pick.label);
    select.replaceChildren(...pick.values.map((v) => h('option', { value: v }, pick.name(v))));
    select.value = state[pick.key];
    $('next').disabled = select.selectedIndex === 0;
    $('prev').disabled = select.selectedIndex === select.options.length - 1;
  }
  const { from, to } = currentRange();
  const withYear = (d) => (state.period.startsWith('m') && state.period !== 'month' ? `${parse(d).getDate()} ${monthName(d.slice(0, 7))}` : shortDate(d));
  $('range').textContent = pick ? pick.name(state[pick.key]) : `${withYear(from)} – ${withYear(to)}`;

  const focused = document.activeElement?.dataset?.chip;
  const everyone = state.athletes.slice(0, MAX).every((a) => state.selected.has(a.id));
  $('chips').replaceChildren(
    ...state.athletes.map((a) => {
      const slot = state.selected.get(a.id);
      return h('button', { type: 'button', class: 'chip', 'data-chip': a.id, 'aria-pressed': String(Boolean(slot)), onclick: () => toggle(a.id) },
        slot ? swatch(slot) : h('span', { class: 'swatch off', 'aria-hidden': 'true' }), a.nickname);
    }),
    state.athletes.length > 1 && !everyone ? h('button', { type: 'button', class: 'link', onclick: () => { state.athletes.forEach((a) => state.selected.has(a.id) || select(a.id)); reload(); } }, 'เลือกทุกคน') : '');
  if (focused) $('chips').querySelector(`[data-chip="${focused}"]`)?.focus();
}

let ticket = 0;
async function reload(fresh = false) {
  savePrefs();
  renderFilters();
  const mine = ++ticket;
  const range = currentRange();
  const ids = [...state.selected.keys()];
  if (!ids.length) {
    state.results = [];
    $('status').textContent = '';
    $('content').replaceChildren(h('p', { class: 'empty panel' }, 'เลือกนักวิ่งอย่างน้อย 1 คน'));
    return;
  }
  $('status').textContent = 'กำลังโหลด…';
  $('content').classList.add('loading');
  try {
    const results = await fetchRuns(ids, range, fresh);
    if (mine !== ticket) return; // ผู้ใช้เปลี่ยนตัวกรองไปแล้ว
    state.results = results;
    $('status').textContent = '';
    render(range);
  } catch (e) {
    if (mine !== ticket) return;
    if (e instanceof NeedLogin) return showLogin();
    $('status').textContent = e.message;
    $('content').replaceChildren();
  } finally {
    if (mine === ticket) $('content').classList.remove('loading');
  }
}

// ---------- แสดงผล ----------
const panel = (title, note, ...body) => h('section', { class: 'panel' }, h('h2', {}, title), note && h('p', { class: 'hint' }, note), ...body);
const stat = (label, value, unit) => h('div', { class: 'stat' }, h('dt', {}, label), h('dd', {}, value, unit && h('small', {}, ` ${unit}`)));

function render(range) {
  const people = state.results.map((r) => ({
    ...r, ...summarize(r.runs), name: state.athletes.find((a) => a.id === r.id)?.nickname ?? '', slot: state.selected.get(r.id),
  }));
  const ok = people.filter((p) => !p.error);
  const ranked = [...ok].sort((a, b) => b.distance - a.distance);
  const withRe = ranked.filter((p) => p.re);
  const errors = people.filter((p) => p.error);
  const days = daysOf(range);
  const plotHost = h('div', {});
  const reHost = h('div', {});
  const trend = buckets(days, today());
  const legend = (list) => many && h('div', { class: 'legend' }, list.map((p) => h('span', {}, swatch(p.slot), p.name)));
  const many = people.length > 1;

  const summary = many
    ? panel('เปรียบเทียบ', 'กดที่ชื่อเพื่อดูคนเดียว', h('div', { class: 'scroll' }, h('table', {},
        h('thead', {}, h('tr', {}, ['นักวิ่ง', 'ระยะสะสม (กม.)', 'Pace เฉลี่ย (/กม.)', 'HR เฉลี่ย', 'RE', 'จำนวนครั้ง', 'เวลา'].map((t) => h('th', { scope: 'col' }, t)))),
        h('tbody', {}, ranked.map((p) => h('tr', {},
          h('th', { scope: 'row' }, h('button', { type: 'button', class: 'link name', onclick: () => only(p.id) }, swatch(p.slot), p.name)),
          h('td', { class: 'strong' }, km(p.distance)), h('td', {}, pace(p.pace)), h('td', {}, p.hr ? String(Math.round(p.hr)) : '–'),
          h('td', {}, p.re ? p.re.toFixed(2) : '–'), h('td', {}, String(p.count)), h('td', {}, duration(p.time))))))))
    : ok[0] && h('dl', { class: 'stats panel' },
        stat('ระยะสะสม', km(ok[0].distance), 'กม.'), stat('จำนวน', String(ok[0].count), 'ครั้ง'), stat('เวลา', duration(ok[0].time)),
        stat('Pace เฉลี่ย', pace(ok[0].pace), '/กม.'), stat('HR เฉลี่ย', ok[0].hr ? String(Math.round(ok[0].hr)) : '–', ok[0].hr && 'bpm'), stat('RE', ok[0].re ? ok[0].re.toFixed(2) : '–'));

  $('content').replaceChildren(...[
    ...errors.map((p) => h('p', { class: 'notice bad' }, `${p.name}: ${p.error}`)),
    summary,
    ok.length && panel('ระยะสะสมรายวัน (กม.)', null,
      legend(ranked), plotHost),
    withRe.length && panel('แนวโน้ม RE', `${{ day: 'รายวัน', week: 'เฉลี่ยรายสัปดาห์', month: 'เฉลี่ยรายเดือน' }[trend.unit]} เส้นขึ้นแปลว่าวิ่งได้เร็วขึ้นที่ HR เท่าเดิม`, legend(withRe), reHost),
    ok.length && h('div', { class: 'pair' },
      panel('ระยะสะสมรวม (กม.)', null, barRows(ranked.map((p) => ({ name: p.name, slot: p.slot, value: p.distance, label: km(p.distance) })))),
      panel('HR เฉลี่ย (bpm)', 'จุดคือค่าเฉลี่ย ต่ำสุดและสูงสุดคือ HR เฉลี่ยของแต่ละครั้งที่วิ่ง', rangeRows(ranked.map((p) => ({ name: p.name, slot: p.slot, avg: p.hr, min: p.hrMin, max: p.hrMax })), { unit: 'bpm', showRange: true })),
      panel('RE ประสิทธิภาพการวิ่ง', 'ความเร็ว (m/s) ÷ HR × 1000 ยิ่งสูงยิ่งดี', rangeRows([...ranked].sort((a, b) => (b.re ?? 0) - (a.re ?? 0)).map((p) => ({ name: p.name, slot: p.slot, avg: p.re, min: p.reMin, max: p.reMax })), { unit: 'RE', digits: 2, pad: 0.5 }))),
    ok.length && runList(ok, many),
    !demo && !many && people[0] && h('p', { class: 'hint end' }, h('button', { type: 'button', class: 'link', onclick: () => askRename(people[0]) }, 'แก้ไขชื่อเล่น'), h('button', { type: 'button', class: 'link danger', onclick: () => askRemove(people[0]) }, `ลบ ${people[0].name} ออกจากระบบ`)),
  ].filter(Boolean));

  const series = ranked.map((p) => ({ name: p.name, slot: p.slot, values: cumulative(p.runs, days, today()) }));
  const reSeries = withRe.map((p) => ({ name: p.name, slot: p.slot, values: reTrend(p.runs, trend) }));
  const bucketTitle = { day: longDate, week: (k) => `สัปดาห์ ${shortDate(k)}`, month: monthName }[trend.unit];
  redraw = () => {
    if (ok.length) plotHost.replaceChildren(lineChart(series, { keys: days, width: plotHost.clientWidth, label: 'ระยะสะสม', title: longDate, format: (v) => `${v.toFixed(1)} กม.`, zero: true }));
    if (withRe.length) reHost.replaceChildren(lineChart(reSeries, { keys: trend.keys, width: reHost.clientWidth, label: 'แนวโน้ม RE', title: bucketTitle, format: (v) => v.toFixed(2), dots: true }));
  };
  redraw();
}
let redraw = () => {};
let lastWidth = innerWidth;
addEventListener('resize', () => { if (innerWidth !== lastWidth) { lastWidth = innerWidth; redraw(); } });

function runList(people, many) {
  const runs = people.flatMap((p) => p.runs.map((r) => ({ ...r, who: p }))).sort((a, b) => b.start.localeCompare(a.start));
  if (!runs.length) return panel('การวิ่งแต่ละครั้ง', null, h('p', { class: 'empty' }, 'ไม่มีการวิ่งในช่วงนี้'));
  const row = (r) => h('tr', {},
      h('td', { class: 'date' }, longDate(r.start.slice(0, 10)), h('small', {}, ` ${r.start.slice(11)}`)),
      many && h('td', { class: 'who' }, swatch(r.who.slot), r.who.name),
      h('td', { class: 'act' }, r.name, !demo && h('a', { href: `https://www.strava.com/activities/${r.id}`, target: '_blank', rel: 'noopener' }, 'View on Strava')),
      h('td', { class: 'strong', 'data-l': 'กม.' }, km(r.distance, 2)),
      h('td', { 'data-l': 'เวลา' }, duration(r.time)),
      h('td', { 'data-l': '/กม.' }, pace(r.time / (r.distance / 1000))),
      h('td', { 'data-l': 'HR' }, r.hr ? String(r.hr) : '–'),
      h('td', { 'data-l': 'RE' }, efficiency(r)?.toFixed(2) ?? '–'));
  const PAGE = 50;
  const body = h('tbody', {});
  const more = h('button', { type: 'button', class: 'more', onclick: () => add() });
  const add = () => {
    body.append(...runs.slice(body.children.length, body.children.length + PAGE).map(row));
    const left = runs.length - body.children.length;
    more.hidden = !left;
    more.textContent = `แสดงเพิ่ม (เหลือ ${left})`;
  };
  add();
  return panel(`การวิ่งแต่ละครั้ง (${runs.length})`, null, h('table', { class: 'runs' },
    h('thead', {}, h('tr', {}, ['วันที่', many && 'นักวิ่ง', 'กิจกรรม', 'ระยะ (กม.)', 'เวลา', 'Pace (/กม.)', 'HR', 'RE'].filter(Boolean).map((t) => h('th', { scope: 'col' }, t)))),
    body), more);
}

function askRename(p) {
  const input = h('input', { id: 'rename', type: 'text', maxlength: '30', value: p.name, 'aria-describedby': 'rename-error' });
  const error = h('p', { id: 'rename-error', class: 'error', 'aria-live': 'polite' });
  const dialog = h('dialog', { onclose: () => dialog.remove() },
    h('form', { onsubmit: async (e) => {
      e.preventDefault();
      error.textContent = '';
      try {
        const { nickname } = await api(`/api/athletes?id=${p.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ nickname: input.value }) });
        state.athletes.find((a) => a.id === p.id).nickname = nickname;
        dialog.close();
        reload();
      } catch (err) { error.textContent = err.message; }
    } },
    h('label', { for: 'rename' }, h('h2', {}, 'ชื่อเล่น')), input, error,
    h('div', { class: 'actions' },
      h('button', { type: 'button', onclick: () => dialog.close() }, 'ยกเลิก'),
      h('button', { type: 'submit', class: 'primary' }, 'บันทึก'))));
  document.body.append(dialog);
  dialog.showModal();
  input.select();
}

function askRemove(p) {
  const dialog = h('dialog', { onclose: () => dialog.remove() },
    h('h2', {}, `ลบ ${p.name} ออกจากระบบ?`),
    h('p', {}, 'การเชื่อมต่อ Strava และข้อมูลที่เก็บไว้จะถูกลบ ถ้าจะกลับมาต้องลงทะเบียนใหม่'),
    h('div', { class: 'actions' },
      h('button', { type: 'button', onclick: () => dialog.close() }, 'ยกเลิก'),
      h('button', { type: 'button', class: 'primary danger', onclick: async () => {
        dialog.close();
        try { await api(`/api/athletes?id=${p.id}`, { method: 'DELETE' }); state.selected.clear(); await start(); } catch (e) { $('status').textContent = e.message; }
      } }, 'ลบ')));
  document.body.append(dialog);
  dialog.showModal();
}

// ---------- เริ่มต้น ----------
function showLogin() { $('app').hidden = true; $('login').hidden = false; $('passcode').focus(); }

async function start() {
  try {
    state.athletes = demo ? demoAthletes() : (await api('/api/athletes')).athletes;
  } catch (e) {
    if (e instanceof NeedLogin) return showLogin();
    $('app').hidden = false;
    $('status').textContent = e.message;
    return;
  }
  $('login').hidden = true;
  $('app').hidden = false;
  if (!state.athletes.length) {
    $('chips').replaceChildren();
    $('status').textContent = '';
    $('content').replaceChildren(h('p', { class: 'empty panel' }, 'ยังไม่มีนักวิ่งในระบบ ส่ง', h('a', { href: '/' }, 'หน้าลงทะเบียน'), 'ให้แต่ละคนเชื่อมต่อ Strava ก่อน'));
    return;
  }
  const prefs = loadPrefs();
  if (PERIODS.includes(prefs.period)) state.period = prefs.period;
  // คนที่เคยเลือกไว้ รวมกับคนที่เพิ่งเข้ามาใหม่
  const seen = prefs.seen ?? prefs.ids ?? [];
  const known = state.athletes.map((a) => a.id).filter((id) => prefs.ids?.includes(id) || !seen.includes(id));
  (known.length ? known : state.athletes.map((a) => a.id)).forEach(select);
  await reload();
}

const shift = (n) => { $('pick-value').selectedIndex += n; state[PICKS[state.period].key] = $('pick-value').value; reload(); };
$('prev').addEventListener('click', () => shift(1));
$('next').addEventListener('click', () => shift(-1));
$('pick-value').addEventListener('change', () => shift(0));
document.querySelectorAll('[data-period]').forEach((b) => b.addEventListener('click', () => { state.period = b.dataset.period; reload(); }));
$('refresh').addEventListener('click', () => reload(true));
$('login-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  $('login-error').textContent = '';
  try {
    await api('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ passcode: $('passcode').value }) });
    $('passcode').value = '';
    await start();
  } catch (err) { $('login-error').textContent = err.message || 'เข้าไม่ได้ ลองใหม่อีกครั้ง'; }
});
$('demo-note').hidden = !demo;
start();
