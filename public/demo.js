import { iso, addDays } from './stats.js';

// ข้อมูลสมมติสำหรับ ?demo ตัวเลขคงที่ทุกครั้งที่เปิดวันเดียวกัน
const PEOPLE = [
  { id: 1, nickname: 'ตัวอย่าง เอ', perWeek: 5, km: 11, pace: 325, hr: 148 },
  { id: 2, nickname: 'ตัวอย่าง บี', perWeek: 4, km: 8, pace: 372, hr: 156 },
  { id: 3, nickname: 'ตัวอย่าง ซี', perWeek: 3, km: 13, pace: 348, hr: 141 },
  { id: 4, nickname: 'ตัวอย่าง ดี', perWeek: 3, km: 6, pace: 415, hr: null },
];
export const demoAthletes = () => PEOPLE.map(({ id, nickname }) => ({ id, nickname, link: null, connected: true }));

export function demoRuns(id, from, to) {
  const p = PEOPLE.find((x) => x.id === id);
  const today = iso(new Date());
  const runs = [];
  for (let d = from; d <= to && d <= today; d = addDays(d, 1)) {
    let h = id * 7919;
    for (const c of d) h = Math.imul(h ^ c.charCodeAt(0), 16777619) >>> 0;
    const rnd = () => { h = (Math.imul(h, 1664525) + 1013904223) >>> 0; return h / 2 ** 32; };
    rnd(); rnd();
    if (rnd() > p.perWeek / 7) continue;
    const long = rnd() > 0.82;
    const effort = rnd() - 0.5;
    const distance = Math.round(p.km * (long ? 1.9 : 0.6 + rnd() * 0.7) * 1000);
    runs.push({
      id: `${id}-${d}`, name: long ? 'วิ่งยาว' : effort > 0.25 ? 'เทมโป' : 'วิ่งสบาย', start: `${d}T05:${10 + Math.floor(rnd() * 49)}`,
      distance, time: Math.round((distance / 1000) * (p.pace - effort * 50)), hr: p.hr && Math.round(p.hr + effort * 24), type: 'Run',
    });
  }
  return runs.reverse();
}
