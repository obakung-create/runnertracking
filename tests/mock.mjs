export function memoryStore() {
  const m = new Map();
  return {
    m,
    get: async (k) => (m.has(k) ? JSON.parse(m.get(k)) : null),
    setJSON: async (k, v) => { m.set(k, JSON.stringify(v)); },
    delete: async (k) => { m.delete(k); },
    list: async ({ prefix }) => ({ blobs: [...m.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) }),
  };
}

const day = (n) => new Date(Date.now() + 7 * 3600_000 - n * 86400_000).toISOString().slice(0, 10);
export const act = (id, date, over = {}) => ({
  id, name: `Run ${id}`, sport_type: 'Run', start_date_local: `${date}T05:30:00Z`, distance: 10000, moving_time: 3600,
  has_heartrate: true, average_heartrate: 150.4, ...over,
});

/** จำลอง Strava; code ที่ใช้แลก token คือรหัสนักกีฬา */
export function mockStrava(opts = {}) {
  const s = { calls: [], revoked: [], activities: [act(1, day(0)), act(2, day(2), { distance: 5000, moving_time: 1500 }), act(3, day(1), { sport_type: 'Ride' })], refresh: 200, ...opts };
  const reply = (d, status = 200) => new Response(typeof d === 'string' ? d : JSON.stringify(d), { status });
  globalThis.fetch = async (input, init = {}) => {
    const u = new URL(input);
    s.calls.push(u.href);
    if (u.hostname === 'strava.app.link') return reply('<a href="https://www.strava.com/athletes/46881943?x=1">');
    if (u.pathname === '/oauth/token') {
      const b = init.body;
      if (b.get('grant_type') === 'refresh_token') {
        if (s.refresh !== 200) return reply(s.refreshBody ?? { errors: [{ resource: 'RefreshToken', field: 'refresh_token', code: 'invalid' }] }, s.refresh);
        return reply({ access_token: 'a2', refresh_token: 'r2', expires_at: Date.now() / 1000 + 21600 });
      }
      return reply({ athlete: { id: Number(b.get('code')) }, access_token: 'a1', refresh_token: 'r1', expires_at: Date.now() / 1000 + (s.ttl ?? 21600), scope: s.scope ?? 'read activity:read' });
    }
    if (u.pathname === '/oauth/revoke') { s.revoked.push(init.body.get('token')); return reply(''); }
    if (u.pathname.endsWith('/athlete/activities')) {
      const [a, b] = ['after', 'before'].map((k) => Number(u.searchParams.get(k)) * 1000);
      return reply(s.activities.filter((x) => { const t = Date.parse(x.start_date_local) - 7 * 3600_000; return t > a && t < b; }));
    }
    throw new Error(`unexpected ${u}`);
  };
  return s;
}
