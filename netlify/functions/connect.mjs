import { randomBytes } from 'node:crypto';
import { handle, json, sign, cookie, env } from '../lib/auth.mjs';
import { parseLink, resolveAthleteId, authorizeUrl } from '../lib/strava.mjs';

export default handle(async (req) => {
  env('VIEW_PASSCODE');
  const body = await req.json().catch(() => ({}));
  const nickname = String(body.nickname ?? '').trim();
  const link = parseLink(String(body.link ?? '').trim());
  if (!link) return json({ field: 'link', error: 'ลิงก์นี้ไม่ใช่ลิงก์โปรไฟล์ Strava' }, 400);
  if (!nickname || nickname.length > 30) return json({ field: 'nickname', error: 'ใส่ชื่อเล่น 1–30 ตัวอักษร' }, 400);
  if (body.consent !== true) return json({ field: 'consent', error: 'ต้องยินยอมก่อนจึงเชื่อมต่อได้' }, 400);

  const nonce = randomBytes(16).toString('base64url');
  const pending = {
    nonce, nickname, link: link.url, expectedId: await resolveAthleteId(link), exp: Date.now() + 15 * 60_000,
  };
  return json({ url: authorizeUrl(new URL(req.url).origin, nonce) }, 200, {
    'set-cookie': cookie('rt_connect', sign('connect', pending), 900, req),
  });
});

export const config = {
  path: '/api/connect', method: 'POST',
  rateLimit: { windowLimit: 20, windowSize: 60, aggregateBy: ['ip', 'domain'] },
};
