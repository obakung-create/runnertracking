import { km } from './stats.js';

const W = 1080;
const H = 1350; // 4:5 ลงได้ทั้ง Facebook, Instagram และ LINE
const INK = '#10243f';
const font = (weight, size) => `${weight} ${size}px Anuphan, "Noto Sans Thai", sans-serif`;

function fit(ctx, text, max) {
  if (ctx.measureText(text).width <= max) return text;
  const chars = [...new Intl.Segmenter('th', { granularity: 'grapheme' }).segment(text)].map((s) => s.segment);
  while (chars.length && ctx.measureText(`${chars.join('')}…`).width > max) chars.pop();
  return `${chars.join('')}…`;
}
function box(ctx, x, y, w, h, r, fill) {
  ctx.fillStyle = fill;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, r);
  ctx.fill();
}

/** วาดภาพอันดับสำหรับโพสต์ คืนเป็น PNG blob */
export async function drawPoster({ title, subtitle, rows }) {
  const sample = title + subtitle + rows.map((r) => r.name + (r.tag ?? '')).join('');
  await Promise.all([400, 600, 700].map((w) => document.fonts.load(font(w, 40), sample)));
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H });
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffd21f';
  ctx.fillRect(0, 0, W, H);
  // เส้นลู่วิ่งโค้งมุมขวาบน
  ctx.strokeStyle = 'rgba(255,255,255,.75)';
  ctx.lineWidth = 8;
  for (let i = 0; i < 5; i++) { ctx.beginPath(); ctx.arc(W - 10, -20, 60 + i * 30, 0, Math.PI * 2); ctx.stroke(); }

  const X = 64;
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = INK;
  ctx.font = font(700, 92);
  ctx.fillText(title, X, 156);
  ctx.font = font(400, 36);
  ctx.fillText(subtitle, X, 216);

  const top = 268;
  const bottom = H - 96;
  const gap = 14;
  const rh = Math.min(168, (bottom - top - gap * (rows.length - 1)) / rows.length);
  const w = W - X * 2;
  const k = Math.min(1, rh / 132); // ย่อตามจำนวนคน
  const max = Math.max(1, ...rows.map((r) => r.distance));
  rows.forEach((r, i) => {
    const y = top + i * (rh + gap);
    const mid = y + rh / 2;
    const last = r.tag && r.rank !== 1;
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(X, y, w, rh, 22);
    ctx.clip();
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(X, y, w, rh);
    ctx.fillStyle = r.rank === 1 ? '#a9dcff' : last ? '#ffd3c7' : '#e3f4ff';
    ctx.fillRect(X, y, (w * r.distance) / max, rh);
    ctx.restore();

    const line = (size) => mid + size * 0.35;
    const big = Math.max(38, 58 * k);
    ctx.fillStyle = INK;
    ctx.textAlign = 'center';
    ctx.font = font(700, big);
    ctx.fillText(String(r.rank), X + 64, line(big));

    ctx.textAlign = 'right';
    ctx.font = font(400, 30);
    const unit = ctx.measureText(' กม.').width;
    ctx.fillText('กม.', X + w - 32, line(big));
    ctx.font = font(700, big);
    const dist = km(r.distance);
    ctx.fillText(dist, X + w - 32 - unit, line(big));
    const right = X + w - 32 - unit - ctx.measureText(dist).width - 24;

    ctx.textAlign = 'left';
    const ts = Math.max(26, 32 * k);
    ctx.font = font(700, ts);
    const tagW = r.tag ? ctx.measureText(r.tag).width + 36 : 0;
    const ns = Math.max(36, 48 * k);
    ctx.font = font(600, ns);
    const nameX = X + 124;
    const name = fit(ctx, r.name, right - nameX - (tagW ? tagW + 20 : 0));
    ctx.fillText(name, nameX, line(ns));
    if (r.tag) {
      const tx = nameX + ctx.measureText(name).width + 20;
      const th = ts * 1.75;
      box(ctx, tx, mid - th / 2, tagW, th, th / 2, last ? '#c8321a' : '#0a5fd1');
      ctx.fillStyle = '#ffffff';
      ctx.font = font(700, ts);
      ctx.fillText(r.tag, tx + 18, line(ts));
    }
  });

  ctx.fillStyle = INK;
  ctx.font = font(600, 30);
  ctx.fillText('Runner Tracking', X, H - 42);
  ctx.textAlign = 'right';
  ctx.font = font(400, 30);
  ctx.fillText('Powered by Strava', W - X, H - 42);
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('toBlob'))), 'image/png'));
}
