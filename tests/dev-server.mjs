// เปิดเว็บในเครื่องโดยจำลอง Strava และที่เก็บข้อมูล: npm run demo แล้วเปิด http://localhost:8888
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname } from 'node:path';
import { memoryStore, mockStrava } from './mock.mjs';
import { setStore } from '../netlify/lib/store.mjs';

Object.assign(process.env, { STRAVA_CLIENT_ID: '1', STRAVA_CLIENT_SECRET: 'dev-secret', VIEW_PASSCODE: 'demo-pass' });
setStore(memoryStore());
mockStrava();
const routes = {};
for (const n of ['connect', 'callback', 'login', 'athletes', 'runs']) {
  const m = await import(`../netlify/functions/${n}.mjs`);
  routes[m.config.path] = m;
}
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css' };
http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost:8888');
  const route = routes[url.pathname];
  if (route) {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const out = await route.default(new Request(url, { method: req.method, headers: req.headers, body: chunks.length ? Buffer.concat(chunks) : undefined }));
    // แทนหน้าอนุญาตของ Strava ด้วยการอนุญาตทันที
    const text = (await out.text()).replace(/https:\/\/www\.strava\.com\/oauth\/authorize\?[^"]*state=([\w-]+)/, '/api/callback?code=46881943&scope=read,activity:read&state=$1');
    res.writeHead(out.status, Object.fromEntries(out.headers));
    return res.end(text);
  }
  try {
    const p = url.pathname === '/' ? '/index.html' : url.pathname.replace(/\.\./g, '');
    res.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'text/plain' });
    res.end(await readFile(new URL(`../public${p}`, import.meta.url)));
  } catch { res.writeHead(404); res.end(); }
}).listen(8888, () => console.log('http://localhost:8888  (รหัสเข้าดู: demo-pass)'));
