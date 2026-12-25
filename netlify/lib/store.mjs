import { getStore } from '@netlify/blobs';

let override = null;
/** ใช้ในเทสต์และ dev server เท่านั้น */
export const setStore = (s) => { override = s; };

const store = () => override ?? getStore({ name: 'runnertracking', consistency: 'strong' });

const athleteKey = (id) => `athlete/${id}`;
const cachePrefix = (id) => `cache/${id}/`;

export const getAthlete = (id) => store().get(athleteKey(id), { type: 'json' });
export const saveAthlete = (a) => store().setJSON(athleteKey(a.id), a);

export async function listAthletes() {
  const { blobs } = await store().list({ prefix: 'athlete/' });
  const all = await Promise.all(blobs.map((b) => store().get(b.key, { type: 'json' })));
  return all.filter(Boolean).sort((a, b) => a.joinedAt - b.joinedAt);
}

export const getCache = (id, month) => store().get(cachePrefix(id) + month, { type: 'json' });
export const saveCache = (id, month, value) => store().setJSON(cachePrefix(id) + month, value);

export async function clearCache(id) {
  const { blobs } = await store().list({ prefix: cachePrefix(id) });
  await Promise.all(blobs.map((b) => store().delete(b.key)));
}

export async function deleteAthlete(id) {
  await store().delete(athleteKey(id));
  await clearCache(id);
}

/** ลบข้อมูลการวิ่งที่เก็บไว้นานเกิน maxAgeMs */
export async function purgeCache(maxAgeMs, now = Date.now()) {
  const { blobs } = await store().list({ prefix: 'cache/' });
  await Promise.all(blobs.map(async (b) => {
    const entry = await store().get(b.key, { type: 'json' });
    if (!entry || now - entry.fetchedAt > maxAgeMs) await store().delete(b.key);
  }));
}
