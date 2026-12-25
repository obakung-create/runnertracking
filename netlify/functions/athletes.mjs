import { handle, json } from '../lib/auth.mjs';
import { listAthletes, getAthlete, deleteAthlete } from '../lib/store.mjs';
import { revoke } from '../lib/strava.mjs';

export default handle(async (req) => {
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

export const config = { path: '/api/athletes', method: ['GET', 'DELETE'] };
