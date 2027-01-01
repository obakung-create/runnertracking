import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { memoryStore, mockStrava, act } from './mock.mjs';
import { setStore, purgeCache } from '../netlify/lib/store.mjs';
import { parseLink, monthsBetween } from '../netlify/lib/strava.mjs';
import connect from '../netlify/functions/connect.mjs';
import callback from '../netlify/functions/callback.mjs';
import login from '../netlify/functions/login.mjs';
import athletes from '../netlify/functions/athletes.mjs';
import runs from '../netlify/functions/runs.mjs';
import { summarize, cumulative, efficiency, rank, buckets, reTrend, rangeOf, daysOf, pace, duration, ticks } from '../public/stats.js';

const O = 'https://app.test';
const ID = 46881943;
const SHORT = 'https://strava.app.link/MwXbcuz198b';
let store;
beforeEach(() => {
  Object.assign(process.env, { STRAVA_CLIENT_ID: '1', STRAVA_CLIENT_SECRET: 's', VIEW_PASSCODE: 'secret-pass' });
  store = memoryStore();
  setStore(store);
});
const post = (path, body) => new Request(O + path, { method: 'POST', body: JSON.stringify(body) });
const cookieOf = (res) => res.headers.get('set-cookie').split(';')[0];
const get = (path, cookie, method = 'GET') => new Request(O + path, { method, headers: cookie ? { cookie } : {} });

async function join({ code = ID, link = SHORT } = {}) {
  const res = await connect(post('/api/connect', { link, nickname: 'ฮุย', consent: true }));
  const { url } = await res.json();
  const state = new URL(url).searchParams.get('state');
  const back = await callback(get(`/api/callback?code=${code}&state=${state}`, cookieOf(res)));
  return back.headers.get('location');
}
const session = async () => cookieOf(await login(post('/api/login', { passcode: 'secret-pass' })));
const load = async (from, to) => (await (await runs(get(`/api/runs?ids=${ID}&from=${from}&to=${to}`, await session()))).json()).results[0];

test('รับลิงก์ Strava เฉพาะรูปแบบที่ถูก', () => {
  assert.equal(parseLink('strava.com/athletes/123?x=1').id, 123);
  assert.equal(parseLink(SHORT).short, true);
  for (const bad of ['https://evil.com/athletes/1', 'https://strava.com.evil.com/athletes/1', 'https://www.strava.com/activities/1', '']) assert.equal(parseLink(bad), null);
});

test('ลงทะเบียนด้วยลิงก์สั้นได้ และไม่ส่ง token ออกหน้าเว็บ', async () => {
  mockStrava();
  assert.equal(await join(), '/?result=ok');
  const text = await (await athletes(get('/api/athletes', await session()))).text();
  assert.match(text, /ฮุย/);
  assert.doesNotMatch(text, /token|"r1"|"a1"/i);
});

test('ลงทะเบียนบัญชีเดิมซ้ำ: อัปเดตแทนการเพิ่มคน และ Strava ต้องถามทุกครั้ง', async () => {
  mockStrava();
  await join();
  assert.equal(await join(), '/?result=updated');
  assert.equal(store.m.size, 1);
  assert.equal(await join({ code: 999 }), '/?result=mismatch');
  const res = await connect(post('/api/connect', { link: SHORT, nickname: 'ฮุย', consent: true }));
  assert.match((await res.json()).url, /approval_prompt=force/);
});

test('บัญชีที่อนุญาตไม่ตรงกับลิงก์: ไม่บันทึกและถอนสิทธิ์', async () => {
  const s = mockStrava();
  assert.equal(await join({ code: 999 }), '/?result=mismatch');
  assert.equal(store.m.size, 0);
  assert.deepEqual(s.revoked, ['r1']);
});

test('ไม่ได้ให้สิทธิ์ดูกิจกรรม หรือ state ปลอม: ปฏิเสธ', async () => {
  mockStrava({ scope: 'read' });
  assert.equal(await join(), '/?result=scope');
  const res = await callback(get('/api/callback?code=1&state=x', 'rt_connect=abc.def'));
  assert.equal(res.headers.get('location'), '/?result=expired');
});

test('ไม่ยินยอมก็เชื่อมต่อไม่ได้', async () => {
  mockStrava();
  assert.equal((await connect(post('/api/connect', { link: SHORT, nickname: 'ฮุย' }))).status, 400);
});

test('ข้อมูลต้องมีรหัส และเปลี่ยนรหัสแล้ว session เดิมใช้ไม่ได้', async () => {
  mockStrava();
  assert.equal((await login(post('/api/login', { passcode: 'x' }))).status, 401);
  assert.equal((await runs(get('/api/runs?ids=1&from=2026-12-01&to=2026-12-02'))).status, 401);
  const c = await session();
  process.env.VIEW_PASSCODE = 'new-pass';
  assert.equal((await athletes(get('/api/athletes', c))).status, 401);
  delete process.env.VIEW_PASSCODE;
  assert.equal((await athletes(get('/api/athletes', c))).status, 503);
});

test('คัดเฉพาะการวิ่งตามวันที่ท้องถิ่น รวมขอบเดือน และใช้ข้อมูลที่เก็บไว้', async () => {
  const s = mockStrava({ activities: [
    act(1, '2026-10-31'), act(2, '2026-11-01', { start_date_local: '2026-11-01T00:10:00Z' }),
    act(3, '2026-11-30', { start_date_local: '2026-11-30T23:50:00Z' }), act(4, '2026-12-01'),
    act(5, '2026-11-15', { sport_type: 'Ride' }), act(6, '2026-11-15', { sport_type: 'TrailRun', has_heartrate: false }),
  ] });
  await join();
  const r = await load('2026-11-01', '2026-11-30');
  assert.deepEqual(r.runs.map((x) => x.id), ['3', '6', '2']);
  assert.equal(r.runs[1].hr, null);
  const n = s.calls.length;
  await load('2026-11-10', '2026-11-20');
  assert.equal(s.calls.length, n);
});

test('ช่วงทั้งปีดึงรวบในครั้งเดียว และใช้ข้อมูลรายเดือนที่เก็บไว้ต่อได้', async () => {
  const s = mockStrava({ activities: [act(1, '2025-01-01'), act(2, '2025-06-15'), act(3, '2025-12-31'), act(4, '2026-01-01')] });
  await join();
  const n = s.calls.length;
  assert.deepEqual((await load('2025-01-01', '2025-12-31')).runs.map((x) => x.id), ['3', '2', '1']);
  assert.equal(s.calls.length, n + 1);
  assert.equal((await load('2025-06-01', '2025-06-30')).runs.length, 1);
  assert.equal(s.calls.length, n + 1);
  assert.equal((await runs(get(`/api/runs?ids=${ID}&from=2024-01-01&to=2025-12-31`, await session()))).status, 400);
});

test('ต่ออายุ token เมื่อหมด และเก็บตัวใหม่', async () => {
  mockStrava({ ttl: -10 });
  await join();
  assert.equal((await load('2026-11-01', '2026-11-02')).error, undefined);
  assert.equal(JSON.parse(store.m.get(`athlete/${ID}`)).refreshToken, 'r2');
});

test('นักกีฬายกเลิกสิทธิ์: ลบ token และข้อมูล แต่ secret ผิดต้องไม่ลบ', async () => {
  const s = mockStrava({ ttl: -10, refresh: 401, refreshBody: { errors: [{ resource: 'Application', field: 'client_secret', code: 'invalid' }] } });
  await join();
  store.m.set(`cache/${ID}/2026-01`, '{"fetchedAt":1,"runs":[]}');
  await load('2026-11-01', '2026-11-02');
  assert.equal(JSON.parse(store.m.get(`athlete/${ID}`)).refreshToken, 'r1');
  Object.assign(s, { refresh: 400, refreshBody: undefined });
  assert.match((await load('2026-11-01', '2026-11-02')).error, /เชื่อมต่อ/);
  assert.equal(JSON.parse(store.m.get(`athlete/${ID}`)).refreshToken, undefined);
  assert.equal(store.m.has(`cache/${ID}/2026-01`), false);
});

test('แก้ชื่อเล่น: ต้องมีรหัส และไม่กระทบการเชื่อมต่อ', async () => {
  mockStrava();
  await join();
  const patch = (nickname, cookie) => athletes(new Request(`${O}/api/athletes?id=${ID}`, { method: 'PATCH', headers: cookie ? { cookie } : {}, body: JSON.stringify({ nickname }) }));
  const c = await session();
  assert.equal((await patch('ใหม่')).status, 401);
  assert.equal((await patch('  ', c)).status, 400);
  assert.equal((await patch(' ใหม่ ', c)).status, 200);
  const a = JSON.parse(store.m.get(`athlete/${ID}`));
  assert.deepEqual([a.nickname, a.refreshToken], ['ใหม่', 'r1']);
});

test('ลบนักกีฬา และล้างข้อมูลเก่า', async () => {
  const s = mockStrava();
  await join();
  await athletes(get(`/api/athletes?id=${ID}`, await session(), 'DELETE'));
  assert.equal(store.m.size, 0);
  assert.deepEqual(s.revoked, ['r1']);
  store.m.set('cache/1/old', '{"fetchedAt":0}');
  store.m.set('cache/1/new', JSON.stringify({ fetchedAt: Date.now() }));
  await purgeCache(1000);
  assert.deepEqual([...store.m.keys()], ['cache/1/new']);
});

test('อันดับ: มากไปน้อย คนแรกและคนสุดท้ายมีป้าย', () => {
  const r = rank([{ name: 'ก', distance: 5 }, { name: 'ข', distance: 9 }, { name: 'ค', distance: 1 }]);
  assert.deepEqual(r.map((x) => [x.rank, x.name, x.tag]), [[1, 'ข', 'ตี๋น้อย 30%'], [2, 'ก', null], [3, 'ค', 'ตี๋น้อย 70%']]);
  assert.equal(rank([{ name: 'ก', distance: 5 }])[0].tag, 'ตี๋น้อย 30%');
});

test('การคำนวณสรุป', () => {
  const list = [
    { start: '2026-12-01T05:00', distance: 10000, time: 3000, hr: 140 },
    { start: '2026-12-03T05:00', distance: 5000, time: 1000, hr: 180 },
    { start: '2026-12-03T18:00', distance: 5000, time: 2000, hr: null },
  ];
  const s = summarize(list);
  assert.equal(s.distance, 20000);
  assert.equal(pace(s.pace), '5:00');
  assert.equal(s.hr, 150);
  assert.equal(summarize([...list, { start: '2026-12-04T05:00', distance: 0, time: 95, hr: 80 }]).hrMin, 140);
  assert.equal(summarize([]).pace, null);
  assert.equal(summarize([]).re, null);
  // เซี่ยงไฮ้ 42.195 กม. pace 4:36 HR 171.1 เคยคำนวณไว้ 21.16
  assert.ok(Math.abs(efficiency({ distance: 42195, time: 42.195 * 276, hr: 171.1 }) - 21.16) < 0.03);
  assert.equal(efficiency({ distance: 3, time: 20, hr: 80 }), null);
  assert.equal(s.re.toFixed(3), (15000 / 4000 / 150 * 1000).toFixed(3));
  assert.deepEqual(cumulative(list, daysOf({ from: '2026-12-01', to: '2026-12-05' }), '2026-12-04'), [10, 10, 20, 20]);
  assert.deepEqual(rangeOf('week', '', '2026-12-25'), { from: '2026-12-19', to: '2026-12-25' });
  assert.deepEqual(rangeOf('month', '', '2026-12-25'), { from: '2026-11-26', to: '2026-12-25' });
  assert.deepEqual(rangeOf('calendar', '2028-02', ''), { from: '2028-02-01', to: '2028-02-29' });
  assert.deepEqual(rangeOf('m3', '', '2026-05-31'), { from: '2026-03-01', to: '2026-05-31' });
  assert.deepEqual(rangeOf('m12', '', '2026-12-26'), { from: '2025-12-27', to: '2026-12-26' });
  assert.deepEqual(rangeOf('year', '', '', '2025'), { from: '2025-01-01', to: '2025-12-31' });
  const wk = buckets(daysOf({ from: '2026-10-01', to: '2026-12-26' }), '2026-12-26');
  assert.equal(wk.unit, 'week');
  assert.equal(wk.keys[0], '2026-09-28');
  assert.equal(reTrend(list, wk).filter((v) => v != null).length, 1);
  assert.deepEqual(buckets(daysOf(rangeOf('year', '', '', '2026')), '2026-03-05').keys, ['2026-01', '2026-02', '2026-03']);
  assert.equal(duration(3725), '1:02:05');
  assert.equal(pace(359.7), '6:00');
  assert.deepEqual(ticks(0, 95), [0, 50, 100]);
  assert.deepEqual(monthsBetween('2026-12-20', '2027-01-05'), ['2026-12', '2027-01']);
});
