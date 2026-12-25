// การคำนวณล้วน ไม่แตะหน้าเว็บ ใช้ทั้งในหน้าและในเทสต์
const pad = (n) => String(n).padStart(2, '0');
export const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
export const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return iso(d); };

export function rangeOf(period, month, today) {
  if (period === 'week') return { from: addDays(today, -6), to: today };
  if (period === 'month') return { from: addDays(today, -29), to: today };
  const [y, m] = month.split('-').map(Number);
  return { from: `${month}-01`, to: iso(new Date(y, m, 0)) };
}

export function daysOf({ from, to }) {
  const out = [];
  for (let d = from; d <= to; d = addDays(d, 1)) out.push(d);
  return out;
}

/**
 * RE (Running Efficiency) = ความเร็ว (m/s) ÷ HR เฉลี่ย × 1000 ยิ่งสูงยิ่งดี
 * วิ่งสั้นกว่า 100 เมตรไม่คิด เพราะมักเป็นการกดบันทึกพลาด
 */
export const efficiency = (r) => (r.hr && r.time && r.distance >= 100 ? (r.distance / r.time / r.hr) * 1000 : null);

export function summarize(runs) {
  const sum = (list, f) => list.reduce((t, r) => t + f(r), 0);
  const distance = sum(runs, (r) => r.distance);
  const time = sum(runs, (r) => r.time);
  const withHr = runs.filter((r) => r.hr);
  const withRe = runs.filter((r) => efficiency(r));
  const reAll = withRe.map(efficiency);
  const hrTime = sum(withHr, (r) => r.time);
  return {
    count: runs.length,
    distance,
    time,
    pace: distance ? time / (distance / 1000) : null,
    // ถ่วงด้วยเวลา ครั้งที่วิ่งนานมีน้ำหนักมากกว่า
    hr: hrTime ? sum(withHr, (r) => r.hr * r.time) / hrTime : null,
    hrMin: withHr.length ? Math.min(...withHr.map((r) => r.hr)) : null,
    hrMax: withHr.length ? Math.max(...withHr.map((r) => r.hr)) : null,
    // ระยะรวมต่อจำนวนครั้งที่หัวใจเต้นรวม เท่ากับ pace รวมคู่กับ HR ถ่วงเวลา
    re: withRe.length ? (sum(withRe, (r) => r.distance) / sum(withRe, (r) => r.hr * r.time)) * 1000 : null,
    reMin: withRe.length ? Math.min(...reAll) : null,
    reMax: withRe.length ? Math.max(...reAll) : null,
  };
}

/** ระยะสะสมรายวัน (กม.) หยุดที่วันนี้ */
export function cumulative(runs, days, today) {
  const byDay = {};
  for (const r of runs) { const d = r.start.slice(0, 10); byDay[d] = (byDay[d] ?? 0) + r.distance; }
  let total = 0;
  return days.filter((d) => d <= today).map((d) => (total += byDay[d] ?? 0) / 1000);
}

export const km = (m, digits = 1) => (m / 1000).toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export function pace(secPerKm) {
  if (!secPerKm || !Number.isFinite(secPerKm)) return '–';
  const s = Math.round(secPerKm);
  return `${Math.floor(s / 60)}:${pad(s % 60)}`;
}
export function duration(sec) {
  const s = Math.round(sec);
  const h = Math.floor(s / 3600);
  return h ? `${h}:${pad(Math.floor(s / 60) % 60)}:${pad(s % 60)}` : `${Math.floor(s / 60)}:${pad(s % 60)}`;
}
const MONTHS = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];
const WEEKDAYS = ['อา.', 'จ.', 'อ.', 'พ.', 'พฤ.', 'ศ.', 'ส.'];
export const shortDate = (s) => { const d = parse(s); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
export const longDate = (s) => `${WEEKDAYS[parse(s).getDay()]} ${shortDate(s)}`;
export const monthName = (s) => { const [y, m] = s.split('-').map(Number); return `${MONTHS[m - 1]} ${y + 543}`; };

/** ขีดแกนที่เป็นเลขกลม */
export function ticks(min, max, n = 4) {
  const raw = (max - min || 1) / n;
  const p = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 5, 10].map((k) => k * p).find((s) => s >= raw);
  const out = [];
  for (let v = Math.floor(min / step) * step; ; v += step) { out.push(Number(v.toFixed(6))); if (v >= max) return out; }
}
