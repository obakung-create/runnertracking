export class NeedLogin extends Error {}

export async function api(path, options) {
  const res = await fetch(path, options);
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) throw new NeedLogin(data.error);
  if (!res.ok) throw new Error(data.error ?? 'โหลดข้อมูลไม่สำเร็จ');
  return data;
}

const $ = (id) => document.getElementById(id);
export function showLogin() { $('app').hidden = true; $('login').hidden = false; $('passcode').focus(); }

/** ฟอร์มใส่รหัสที่ใช้ร่วมกันทุกหน้า ใส่ถูกแล้วเรียก start */
export function bindLogin(start) {
  $('login-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    $('login-error').textContent = '';
    try {
      await api('/api/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ passcode: $('passcode').value }) });
      $('passcode').value = '';
      await start();
    } catch (err) { $('login-error').textContent = err.message || 'เข้าไม่ได้ ลองใหม่อีกครั้ง'; }
  });
}
