const $ = (id) => document.getElementById(id);
const RESULTS = {
  ok: ['good', 'เชื่อมต่อสำเร็จ ผลการวิ่งของคุณจะแสดงในหน้าผลการวิ่ง'],
  updated: ['good', 'บัญชี Strava นี้อยู่ในระบบแล้ว จึงอัปเดตชื่อเล่นให้ ไม่ได้เพิ่มคนใหม่ ถ้าตั้งใจเพิ่มคนอื่น ให้เจ้าของบัญชีเปิดหน้านี้ในเครื่องของตัวเอง'],
  denied: ['bad', 'ยังไม่ได้กดอนุญาตใน Strava ลองเชื่อมต่ออีกครั้ง'],
  scope: ['bad', 'ต้องติ๊กอนุญาตให้ดูกิจกรรมในหน้า Strava ด้วย ลองเชื่อมต่ออีกครั้ง'],
  mismatch: ['bad', 'บัญชี Strava ที่กดอนุญาตไม่ใช่เจ้าของลิงก์ที่กรอก จึงยังไม่ได้เพิ่มใคร ให้เจ้าของลิงก์เปิดหน้านี้ในเครื่องของตัวเองแล้วกดอนุญาตเอง'],
  expired: ['bad', 'ใช้เวลานานเกินไป หรือเปิดคนละเบราว์เซอร์กับตอนกรอก กรอกแล้วเชื่อมต่อใหม่อีกครั้ง'],
  failed: ['bad', 'Strava ไม่รับการเชื่อมต่อ กลุ่มอาจเต็มโควตาแล้ว ให้แจ้งผู้ดูแล'],
};
const r = RESULTS[new URLSearchParams(location.search).get('result')];
if (r) {
  $('result').hidden = false;
  $('result').classList.add(r[0]);
  $('result').textContent = r[1];
  history.replaceState(null, '', location.pathname);
}

const setError = (field, text) => {
  $(`${field}-error`).textContent = text;
  if (field !== 'form') $(field).setAttribute('aria-invalid', String(Boolean(text)));
};
for (const f of ['link', 'nickname', 'consent']) $(f).addEventListener('input', () => setError(f, ''));

$('form').addEventListener('submit', async (e) => {
  e.preventDefault();
  // ข้อความที่แชร์จากแอปมักมีคำอื่นปนมา จึงดึงเฉพาะลิงก์
  const raw = $('link').value.trim();
  const link = raw.match(/https?:\/\/\S+/)?.[0] ?? raw;
  const nickname = $('nickname').value.trim();
  const problems = [
    ['link', /strava\.(com\/athletes\/|app\.link\/)/i.test(link) ? '' : 'ใส่ลิงก์โปรไฟล์ Strava'],
    ['nickname', nickname ? '' : 'ใส่ชื่อเล่น'],
    ['consent', $('consent').checked ? '' : 'ต้องยินยอมก่อนจึงเชื่อมต่อได้'],
  ];
  problems.forEach(([f, t]) => setError(f, t));
  setError('form', '');
  const first = problems.find(([, t]) => t);
  if (first) return $(first[0]).focus();

  $('submit').disabled = true;
  $('submit').textContent = 'กำลังพาไป Strava…';
  try {
    const res = await fetch('/api/connect', {
      method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ link, nickname, consent: true }),
    });
    const data = await res.json();
    if (res.ok) { location.href = data.url; return; }
    setError(data.field ?? 'form', data.error);
  } catch {
    setError('form', 'เชื่อมต่อระบบไม่ได้ ลองใหม่อีกครั้ง');
  }
  $('submit').disabled = false;
  $('submit').textContent = 'เชื่อมต่อกับ Strava';
});
// กดย้อนกลับจาก Strava แล้วปุ่มต้องใช้ได้
addEventListener('pageshow', () => { $('submit').disabled = false; $('submit').textContent = 'เชื่อมต่อกับ Strava'; });
