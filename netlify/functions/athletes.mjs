import { handle, json } from '../lib/auth.mjs';
import { listAthletes, getAthlete, saveAthlete, deleteAthlete } from '../lib/store.mjs';
import { revoke } from '../lib/strava.mjs';

export default handle(async (req) => {
  if (req.method === 'PATCH') {
    const id = new URL(req.url).searchParams.get('id') ?? '';
    const nickname = String((await req.json().catch(() => ({}))).nickname ?? '').trim();
    if (!nickname || nickname.length > 30) return json({ error: 'ใส่ชื่อเล่น 1–30 ตัวอักษร' }, 400);
    const athlete = /^\d+$/.test(id) && await getAthlete(id);
    if (!athlete) return json({ error: 'ไม่พบนักกีฬา' }, 404);
    await saveAthlete({ ...athlete, nickname });
    return json({ ok: true, nickname });
  }
  if (req.method === 'DELETE') {
    const id = new URL(req.url).searchParams.get('id') ?? '';
    const athlete = /^\d+$/.test(id) && await getAthlete(id);
    if (!athlete) return json({ error: 'ไม่พบนักกีฬา' }, 404);
    await revoke(athlete).catch(console.error);
    await deleteAthlete(id);
    return json({ ok: true });
  }
  const all = await listAthletes();
  // ห้ามส่ง token ออกไปที่เบราว์เซอร์
  return json({ athletes: all.map((a) => ({ id: a.id, nickname: a.nickname, link: a.link, connected: Boolean(a.refreshToken) })) });
}, { session: true });

export const config = { path: '/api/athletes', method: ['GET', 'PATCH', 'DELETE'] };
