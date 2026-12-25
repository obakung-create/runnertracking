import { handle, json, checkPasscode, sessionCookie } from '../lib/auth.mjs';

export default handle(async (req) => {
  const { passcode } = await req.json().catch(() => ({}));
  if (!checkPasscode(passcode ?? '')) return json({ error: 'รหัสไม่ถูกต้อง' }, 401);
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie(req) });
});

// จำกัดการเดารหัส
export const config = {
  path: '/api/login', method: 'POST',
  rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
