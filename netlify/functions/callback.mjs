import { handle, verify, readCookie, cookie } from '../lib/auth.mjs';
import { exchangeCode, revoke } from '../lib/strava.mjs';
import { getAthlete, saveAthlete } from '../lib/store.mjs';

export default handle(async (req) => {
  const q = new URL(req.url).searchParams;
  const back = (result) => new Response(null, {
    status: 302,
    headers: { location: `/?result=${result}`, 'cache-control': 'no-store', 'set-cookie': cookie('rt_connect', '', 0, req) },
  });

  const pending = verify('connect', readCookie(req, 'rt_connect'));
  if (!pending || q.get('state') !== pending.nonce) return back('expired');
  if (q.get('error') || !q.get('code')) return back('denied');

  let t;
  try { t = await exchangeCode(q.get('code')); } catch (e) { console.error(e); return back('failed'); }

  const id = t.athlete.id;
  const existing = await getAthlete(id);
  // ถอนสิทธิ์เฉพาะคนที่ยังไม่เคยเชื่อม ไม่ให้กระทบบัญชีที่ใช้งานอยู่
  const tokens = { accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: t.expires_at };
  const reject = async (why) => {
    if (existing?.refreshToken) await saveAthlete({ ...existing, ...tokens });
    else await revoke(tokens).catch(console.error);
    return back(why);
  };
  if (!(t.scope ?? q.get('scope') ?? '').includes('activity:read')) return reject('scope');
  if (pending.expectedId && pending.expectedId !== id) return reject('mismatch');

  await saveAthlete({
    id, nickname: pending.nickname, link: `https://www.strava.com/athletes/${id}`,
    joinedAt: existing?.joinedAt ?? Date.now(), consentAt: Date.now(),
    ...tokens,
  });
  return back(existing?.refreshToken ? 'updated' : 'ok');
});

export const config = { path: '/api/callback', method: 'GET' };
