import { env } from './auth.mjs';
import { getAthlete, saveAthlete, clearCache, getCache, saveCache } from './store.mjs';

const OAUTH = 'https://www.strava.com/oauth';
// Strava จะย้ายไป https://api-v3.strava.com (เริ่มใช้ได้ ม.ค. 2027) เปลี่ยนผ่าน env ได้โดยไม่ต้องแก้โค้ด
const apiBase = () => process.env.STRAVA_API_BASE || 'https://www.strava.com/api/v3';
const RUN_TYPES = new Set(['Run', 'TrailRun', 'VirtualRun']);
const MIN = 60_000;

export class StravaError extends Error {
  constructor(code, message) { super(message); this.code = code; }
}

export function parseLink(input) {
  let url;
  try { url = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`); } catch { return null; }
  const host = url.hostname.toLowerCase();
  if (host === 'strava.app.link' && /^\/[\w-]+$/.test(url.pathname)) {
    return { url: `https://strava.app.link${url.pathname}`, short: true, id: null };
  }
  if (host === 'strava.com' || host === 'www.strava.com') {
    const m = url.pathname.match(/^\/athletes\/([\w.-]+)\/?$/);
    if (m) return { url: `https://www.strava.com/athletes/${m[1]}`, short: false, id: /^\d+$/.test(m[1]) ? Number(m[1]) : null };
  }
  return null;
}

/** หารหัสนักกีฬาจากลิงก์ ถ้าเปิดลิงก์สั้นไม่ได้จะคืน null แล้วใช้ตัวตนจากการกดอนุญาตแทน */
export async function resolveAthleteId(link) {
  if (!link.short) return link.id;
  try {
    const res = await fetch(link.url, { redirect: 'manual', signal: AbortSignal.timeout(5000) });
    const text = `${res.headers.get('location') ?? ''} ${await res.text()}`;
    const m = decodeURIComponent(text.replace(/%(?![0-9a-f]{2})/gi, '%25')).match(/strava\.com\/athletes\/(\d+)/);
    return m ? Number(m[1]) : null;
  } catch { return null; }
}

export function authorizeUrl(origin, state) {
  const u = new URL(`${OAUTH}/authorize`);
  u.search = new URLSearchParams({
    client_id: env('STRAVA_CLIENT_ID'),
    redirect_uri: `${origin}/api/callback`,
    response_type: 'code',
    // ให้ Strava ถามทุกครั้ง ไม่งั้นจะอนุญาตด้วยบัญชีที่ค้างอยู่ในเบราว์เซอร์ทันที
    approval_prompt: 'force',
    scope: 'read,activity:read',
    state,
  });
  return u.href;
}

const tokenRequest = (params) =>
  fetch(`${OAUTH}/token`, {
    method: 'POST',
    body: new URLSearchParams({
      client_id: env('STRAVA_CLIENT_ID'), client_secret: env('STRAVA_CLIENT_SECRET'), ...params,
    }),
  });

export async function exchangeCode(code) {
  const res = await tokenRequest({ code, grant_type: 'authorization_code' });
  if (!res.ok) throw new StravaError('exchange', `Strava ตอบ ${res.status}`);
  return res.json();
}

export async function revoke(athlete) {
  if (!athlete.refreshToken) return;
  const basic = Buffer.from(`${env('STRAVA_CLIENT_ID')}:${env('STRAVA_CLIENT_SECRET')}`).toString('base64');
  const res = await fetch(`${OAUTH}/revoke`, {
    method: 'POST',
    headers: { authorization: `Basic ${basic}` },
    body: new URLSearchParams({ token: athlete.refreshToken }),
  });
  if (!res.ok) throw new StravaError('revoke', `Strava ตอบ ${res.status}`);
}

/** คืน access token ที่ใช้ได้ ถ้านักกีฬายกเลิกสิทธิ์แล้วจะลบ token และข้อมูลที่เก็บไว้ทันที */
export async function accessToken(id, { force = false } = {}) {
  const a = await getAthlete(id);
  if (!a?.refreshToken) throw new StravaError('disconnected', 'ต้องเชื่อมต่อ Strava ใหม่');
  if (!force && a.expiresAt * 1000 > Date.now() + 5 * MIN) return a.accessToken;

  const res = await tokenRequest({ grant_type: 'refresh_token', refresh_token: a.refreshToken });
  if (res.ok) {
    const t = await res.json();
    await saveAthlete({ ...a, accessToken: t.access_token, refreshToken: t.refresh_token, expiresAt: t.expires_at });
    return t.access_token;
  }
  const body = await res.json().catch(() => ({}));
  const badToken = body.errors?.some((e) => /refresh_?token/i.test(`${e.field} ${e.resource}`));
  if (!badToken) throw new StravaError('refresh', `Strava ตอบ ${res.status}`);

  // อีกคำขอหนึ่งอาจเพิ่งต่ออายุไปพร้อมกัน
  const latest = await getAthlete(id);
  if (latest?.refreshToken && latest.refreshToken !== a.refreshToken) return latest.accessToken;
  await saveAthlete({ id: a.id, nickname: a.nickname, link: a.link, joinedAt: a.joinedAt });
  await clearCache(id);
  throw new StravaError('disconnected', 'ต้องเชื่อมต่อ Strava ใหม่');
}

async function apiGet(id, path) {
  let token = await accessToken(id);
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(apiBase() + path, { headers: { authorization: `Bearer ${token}` } });
    if (res.ok) return res.json();
    if (res.status === 401 && attempt === 0) { token = await accessToken(id, { force: true }); continue; }
    if (res.status === 429) throw new StravaError('rate', 'เรียก Strava ถี่เกินโควตา รอประมาณ 15 นาที');
    throw new StravaError('api', `อ่านข้อมูลจาก Strava ไม่ได้ (${res.status})`);
  }
}

const toRun = (a) => ({
  id: String(a.id_str ?? a.id),
  name: a.name,
  start: a.start_date_local.slice(0, 16),
  distance: a.distance,
  time: a.moving_time,
  hr: a.has_heartrate && a.average_heartrate ? Math.round(a.average_heartrate) : null,
  type: a.sport_type ?? a.type,
});

export function monthsBetween(from, to) {
  const out = [];
  let [y, m] = from.split('-').map(Number);
  for (;;) {
    const key = `${y}-${String(m).padStart(2, '0')}`;
    if (key > to.slice(0, 7)) return out;
    out.push(key);
    if (++m > 12) { m = 1; y++; }
  }
}

const monthStart = (month, add = 0) => { const [y, m] = month.split('-').map(Number); return Date.UTC(y, m - 1 + add, 1); };

/** ดึงหลายเดือนติดกันในครั้งเดียว แล้วแยกเก็บเป็นรายเดือน (ตามเวลาท้องถิ่นของกิจกรรม) */
async function fetchMonths(id, months) {
  // เผื่อขอบละ 1 วันสำหรับทุกเขตเวลา แล้วคัดด้วยวันที่ท้องถิ่น
  const after = monthStart(months[0]) / 1000 - 86400;
  const before = monthStart(months.at(-1), 1) / 1000 + 86400;
  const byMonth = Object.fromEntries(months.map((m) => [m, []]));
  for (let page = 1; page <= 15; page++) {
    const list = await apiGet(id, `/athlete/activities?after=${after}&before=${before}&per_page=200&page=${page}`);
    for (const a of list) {
      if (RUN_TYPES.has(a.sport_type ?? a.type)) byMonth[a.start_date_local.slice(0, 7)]?.push(toRun(a));
    }
    if (list.length < 200) break;
  }
  const fetchedAt = Date.now();
  await Promise.all(months.map((m) => saveCache(id, m, { fetchedAt, runs: byMonth[m] })));
  return byMonth;
}

export async function runsBetween(id, from, to, fresh = false) {
  const now = Date.now();
  // เดือนที่ยังมาไม่ถึงไม่ต้องถาม Strava
  const months = monthsBetween(from, to).filter((m) => monthStart(m) < now + 86400_000);
  const maxAge = (m) => (fresh ? MIN : monthStart(m, 1) < now - 2 * 86400_000 ? 6 * 60 * MIN : 10 * MIN);
  const cached = await Promise.all(months.map((m) => getCache(id, m)));
  const byMonth = {};
  const stale = [];
  months.forEach((m, i) => { if (cached[i] && now - cached[i].fetchedAt < maxAge(m)) byMonth[m] = cached[i].runs; else stale.push(m); });
  if (stale.length) Object.assign(byMonth, await fetchMonths(id, monthsBetween(stale[0], stale.at(-1))));
  return Object.values(byMonth).flat()
    .filter((r) => r.start.slice(0, 10) >= from && r.start.slice(0, 10) <= to)
    .sort((a, b) => b.start.localeCompare(a.start));
}
