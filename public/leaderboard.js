import { iso, km, rank, shortDate } from './stats.js';
import { h } from './charts.js';
import { demoAthletes, demoRuns } from './demo.js';
import { NeedLogin, api, showLogin, bindLogin } from './api.js';
import { drawPoster } from './poster.js';

const YEAR = 2027;
const FROM = `${YEAR}-01-01`;
const TO = `${YEAR}-12-31`;
const $ = (id) => document.getElementById(id);
const demo = new URLSearchParams(location.search).has('demo');
let rows = [];
const today = () => { const t = iso(new Date()); return t > TO ? TO : t; };
const asOf = () => `ระยะสะสมตั้งแต่ 1 ม.ค. ถึง ${shortDate(today())} ${YEAR}`;

function render() {
  const max = Math.max(1, ...rows.map((r) => r.distance));
  $('asof').textContent = asOf();
  $('board').replaceChildren(...rows.map((r) => h('li', { class: `place${r.rank === 1 ? ' first' : r.tag ? ' last' : ''}` },
    h('span', { class: 'fill', style: `width:${(r.distance / max) * 100}%`, 'aria-hidden': 'true' }),
    h('span', { class: 'rank' }, String(r.rank)),
    h('span', { class: 'who' }, h('span', { class: 'who-name' }, r.name), r.tag && h('span', { class: 'tag' }, r.tag)),
    h('span', { class: 'dist' }, km(r.distance), h('small', {}, ' กม.')))));
  $('save').disabled = !rows.length;
}

async function start() {
  try {
    const athletes = demo ? demoAthletes() : (await api('/api/athletes')).athletes;
    $('login').hidden = true;
    $('app').hidden = false;
    if (!athletes.length) { $('status').textContent = 'ยังไม่มีนักวิ่งในระบบ'; return; }
    $('status').textContent = 'กำลังโหลด…';
    const results = demo ? athletes.map((a) => ({ id: a.id, runs: demoRuns(a.id, FROM, today()) }))
      : (await api(`/api/runs?ids=${athletes.map((a) => a.id)}&from=${FROM}&to=${TO}`)).results;
    const name = (id) => athletes.find((a) => a.id === id).nickname;
    const failed = results.filter((r) => r.error);
    rows = rank(results.filter((r) => !r.error).map((r) => ({ name: name(r.id), distance: r.runs.reduce((t, x) => t + x.distance, 0) })));
    // ถ้าขาดใครไป อันดับสุดท้ายอาจไม่จริง ต้องบอก
    $('status').textContent = failed.length ? `อันดับยังไม่ครบ อ่านข้อมูลไม่ได้: ${failed.map((r) => `${name(r.id)} (${r.error})`).join(', ')}` : '';
    render();
  } catch (e) {
    if (e instanceof NeedLogin) return showLogin();
    $('app').hidden = false;
    $('status').textContent = e.message;
  }
}

$('save').addEventListener('click', async () => {
  $('save').disabled = true;
  try {
    const blob = await drawPoster({ title: `${YEAR} Leader Board`, subtitle: asOf(), rows });
    const file = new File([blob], `leaderboard-${YEAR}-${today()}.png`, { type: 'image/png' });
    // มือถือ: เปิดเมนูแชร์ เลือกบันทึกลงคลังภาพหรือส่งเข้าแอปได้ทันที
    if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] });
    } else {
      const url = URL.createObjectURL(blob);
      const a = h('a', { href: url, download: file.name });
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10_000);
    }
  } catch (e) {
    if (e.name !== 'AbortError') $('status').textContent = 'บันทึกภาพไม่สำเร็จ ลองกดอีกครั้ง';
  }
  $('save').disabled = false;
});
bindLogin(start);
$('demo-note').hidden = !demo;
start();
