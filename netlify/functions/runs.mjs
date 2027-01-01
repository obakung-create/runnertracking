import { handle, json } from '../lib/auth.mjs';
import { runsBetween, StravaError } from '../lib/strava.mjs';

const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s ?? '') && !Number.isNaN(Date.parse(s));

export default handle(async (req) => {
  const q = new URL(req.url).searchParams;
  const ids = [...new Set((q.get('ids') ?? '').split(',').filter((s) => /^\d+$/.test(s)))].slice(0, 10);
  const from = q.get('from');
  const to = q.get('to');
  if (!ids.length || !isDate(from) || !isDate(to) || from > to || Date.parse(to) - Date.parse(from) > 366 * 86400_000) {
    return json({ error: 'ช่วงเวลาหรือรายชื่อไม่ถูกต้อง' }, 400);
  }
  const results = await Promise.all(ids.map(async (id) => {
    try {
      return { id: Number(id), runs: await runsBetween(id, from, to, q.get('fresh') === '1') };
    } catch (e) {
      if (!(e instanceof StravaError)) console.error(e);
      return { id: Number(id), runs: [], error: e instanceof StravaError ? e.message : 'อ่านข้อมูลไม่สำเร็จ' };
    }
  }));
  return json({ results });
}, { session: true });

export const config = { path: '/api/runs', method: 'GET' };
