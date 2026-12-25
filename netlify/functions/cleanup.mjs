import { listAthletes, purgeCache } from '../lib/store.mjs';
import { accessToken } from '../lib/strava.mjs';

// ทุกวัน: ลบข้อมูลการวิ่งที่เก็บเกิน 5 วัน (Strava ให้เก็บได้ไม่เกิน 7 วัน)
// และตรวจว่าใครยกเลิกสิทธิ์ไปแล้ว เพื่อลบข้อมูลของคนนั้น
export default async () => {
  await purgeCache(5 * 86400_000);
  for (const a of await listAthletes()) {
    if (a.refreshToken) await accessToken(a.id).catch((e) => console.warn(a.id, e.message));
  }
};

export const config = { schedule: '@daily' };
