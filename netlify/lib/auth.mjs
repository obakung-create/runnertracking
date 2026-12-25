import { createHmac, createHash, timingSafeEqual } from 'node:crypto';

export class ConfigError extends Error {}

export function env(name) {
  const v = process.env[name];
  if (!v) throw new ConfigError(`ยังไม่ได้ตั้งค่า ${name}`);
  return v;
}

const hmac = (purpose, text) =>
  createHmac('sha256', env('STRAVA_CLIENT_SECRET')).update(`${purpose}:${text}`).digest('base64url');

const same = (a, b) => {
  const h = (s) => createHash('sha256').update(String(s)).digest();
  return timingSafeEqual(h(a), h(b));
};

/** ข้อมูลที่เซ็นกำกับ ใช้เก็บในคุกกี้ */
export function sign(purpose, data) {
  const body = Buffer.from(JSON.stringify(data)).toString('base64url');
  return `${body}.${hmac(purpose, body)}`;
}

export function verify(purpose, token) {
  const [body, sig] = String(token ?? '').split('.');
  if (!body || !sig || !same(sig, hmac(purpose, body))) return null;
  const data = JSON.parse(Buffer.from(body, 'base64url').toString());
  return data.exp > Date.now() ? data : null;
}

export function readCookie(req, name) {
  for (const part of (req.headers.get('cookie') ?? '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
}

export function cookie(name, value, maxAge, req) {
  const secure = new URL(req.url).protocol === 'https:' ? '; Secure' : '';
  return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`;
}

// ผูกกับรหัสปัจจุบัน: เปลี่ยนรหัสแล้วทุกเครื่องต้องใส่ใหม่
const sessionPurpose = () => `session:${env('VIEW_PASSCODE')}`;
const SESSION_SECONDS = 30 * 86400;

export const checkPasscode = (code) => same(code, env('VIEW_PASSCODE'));
export const sessionCookie = (req) =>
  cookie('rt_session', sign(sessionPurpose(), { exp: Date.now() + SESSION_SECONDS * 1000 }), SESSION_SECONDS, req);
export const hasSession = (req) => Boolean(verify(sessionPurpose(), readCookie(req, 'rt_session')));

export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

/** ครอบ handler ให้ตอบ error เป็น JSON ภาษาไทยเสมอ */
export const handle = (fn, { session = false } = {}) => async (req, ctx) => {
  try {
    if (session && !hasSession(req)) return json({ error: 'ต้องใส่รหัสก่อน' }, 401);
    return await fn(req, ctx);
  } catch (e) {
    if (e instanceof ConfigError) return json({ error: e.message }, 503);
    console.error(e);
    return json({ error: 'ระบบขัดข้อง ลองใหม่อีกครั้ง' }, 500);
  }
};
