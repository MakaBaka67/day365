// Uptime Kuma 2.5.13: a maintenance window planned for every 3 days must start every 3 days.
// It starts once and then never again (upstream issue #8192, reported by its users).
//
//   git clone --depth 1 --branch 2.5.13 https://github.com/louislam/uptime-kuma && cd uptime-kuma
//   npm install && mkdir -p dist && echo '<html></html>' > dist/index.html
//   npx day365 --days 20 --start 2027-01-04T12:00:00Z --tz UTC --port 3001 \
//     --env UPTIME_KUMA_DB_TYPE=sqlite --scenario ../day365/examples/uptime-kuma.mjs -- node server/server.js
//
// Needs socket.io-client next to this file: npm install --no-save socket.io-client
import { createRequire } from 'node:module';
const { io } = createRequire(import.meta.url)('socket.io-client');
const ask = (s, ...a) => new Promise((ok, no) => { const t = setTimeout(() => no(new Error('no answer to ' + a[0])), 8000); s.emit(...a, (r) => { clearTimeout(t); ok(r); }); });
export async function setup(ctx) {
  const s = ctx.state.s = io(`http://127.0.0.1:${ctx.port}`, { transports: ['websocket'] });
  ctx.state.list = {}; s.on('maintenanceList', (l) => { ctx.state.list = l; });
  await new Promise((ok, no) => { s.on('setup', () => setTimeout(ok, 500)); s.on('connect_error', no); setTimeout(() => no(new Error('no setup event')), 10000); });
  const a = await ask(s, 'setup', 'admin', 'Day365-test-only'); if (!a.ok) throw new Error('setup: ' + a.msg);
  const b = await ask(s, 'login', { username: 'admin', password: 'Day365-test-only', token: '' }); if (!b.ok) throw new Error('login: ' + b.msg);
  const c = await ask(s, 'addMaintenance', { title: 'every 3 days', description: '', strategy: 'recurring-interval', intervalDay: 3, timezoneOption: 'UTC', active: true, dateRange: ['2027-01-04 00:00:00'], timeRange: [{ hours: 11, minutes: 0 }, { hours: 14, minutes: 0 }], weekdays: [], daysOfMonth: [], cron: '', durationMinutes: 60 });
  if (!c.ok) throw new Error('addMaintenance: ' + c.msg); ctx.state.id = c.maintenanceID; ctx.state.seen = [];
}
export const promises = {
  'maintenance "every 3 days" keeps starting': async ({ state, day }) => {
    if (!state.s.connected) await new Promise((ok) => state.s.once('connect', () => setTimeout(ok, 300)));
    await ask(state.s, 'login', { username: 'admin', password: 'Day365-test-only', token: '' });
    const r = await ask(state.s, 'getMaintenanceList').catch(() => null); await new Promise((ok) => setTimeout(ok, 30));
    const m = state.list[state.id]; if (!m) return 'maintenance not found';
    if (m.status === 'under-maintenance') state.seen.push(day);
    const last = state.seen.at(-1) ?? 0; return day - last <= 3 || `last started on day ${last}`;
  },
};
export async function finish({ state }) { console.error('started on days', state.seen.slice(0, 20).join(',')); state.s.close(); }
