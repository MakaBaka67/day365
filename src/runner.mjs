import net from 'node:net';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { fileURLToPath, pathToFileURL } from 'node:url';

const DAY = 864e5;
const PRELOAD = fileURLToPath(new URL('./preload.cjs', import.meta.url));

/** Copy the project so a simulated year never touches the real data. node_modules is linked. */
export function sandbox(cwd) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'day365-')));
  fs.cpSync(cwd, dir, { recursive: true, verbatimSymlinks: true, filter: (s) => { const r = path.relative(cwd, s); return r !== 'node_modules' && r !== '.git'; } });
  // Link the nearest node_modules, which may sit higher up in a monorepo.
  for (let d = path.resolve(cwd); ; d = path.dirname(d)) {
    const nm = path.join(d, 'node_modules');
    if (fs.existsSync(nm)) { fs.symlinkSync(fs.realpathSync(nm), path.join(dir, 'node_modules'), 'junction'); break; }
    if (d === path.dirname(d)) break;
  }
  return dir;
}

const freePort = () => new Promise((ok, no) => { const s = net.createServer(); s.on('error', no); s.listen(0, '127.0.0.1', () => { const { port } = s.address(); s.close(() => ok(port)); }); });

function requester(port) {
  const agent = new http.Agent({ keepAlive: false });
  return (method, url, { body, headers = {}, timeout = 15000 } = {}) => new Promise((ok) => {
    const t = process.hrtime.bigint();
    const ms = () => Number(process.hrtime.bigint() - t) / 1e6;
    const data = body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body);
    const h = { ...(data !== undefined && typeof body !== 'string' ? { 'content-type': 'application/json' } : {}), ...(data !== undefined ? { 'content-length': Buffer.byteLength(data) } : {}), ...headers };
    const r = http.request({ host: '127.0.0.1', port, method, path: url, headers: h, agent, timeout }, (x) => {
      let d = ''; x.setEncoding('utf8'); x.on('data', (c) => { d += c; }); x.on('end', () => ok({ status: x.statusCode, headers: x.headers, text: d, ms: ms(), get json() { try { return JSON.parse(d); } catch { return undefined; } } }));
      x.on('error', () => ok({ status: 0, error: 'aborted', text: d, headers: {}, ms: ms() }));
    });
    r.on('timeout', () => r.destroy(new Error('timeout')));
    r.on('error', (e) => ok({ status: 0, error: e.code || e.message, text: '', headers: {}, ms: ms() }));
    r.end(data);
  });
}

/** SQL that asks the database for the time gets the real time, not the simulated one. Tell the user. */
function nativeClocks(dir) {
  const hits = [], re = /CURRENT_TIMESTAMP|\b(?:datetime|DATETIME)\(\s*['"]now|(?<![.\w])NOW\(\)|(?<![.\w])unixepoch\(\s*\)|@default\(now\(\)\)/;
  const skip = /^(node_modules|dist|build|public|test|tests|docs|\..*)$/;
  const walk = (d, depth) => {
    if (depth > 6 || hits.length >= 5) return;
    for (const e of fs.readdirSync(d, { withFileTypes: true })) {
      if (skip.test(e.name)) continue;
      const p = path.join(d, e.name);
      try { if (e.isDirectory()) walk(p, depth + 1); else if (/\.(m?[jt]s|cjs|sql|prisma)$/.test(e.name) && fs.statSync(p).size < 5e5 && re.test(fs.readFileSync(p, 'utf8')) && hits.length < 5) hits.push(path.relative(dir, p)); } catch {}
    }
  };
  walk(dir, 0); return hits;
}

function dirSizes(dir) {
  const out = {};
  const walk = (d) => { for (const e of fs.readdirSync(d, { withFileTypes: true })) { if (e.name === 'node_modules' || e.name === '.git') continue; const p = path.join(d, e.name); try { if (e.isDirectory()) walk(p); else if (e.isFile()) out[path.relative(dir, p)] = fs.statSync(p).size; } catch {} } };
  walk(dir); return out;
}

/** One pass. `moveTime:false` is the control run: same load, clock stays on day 0. */
export async function simulate(opt, moveTime = true) {
  const { command, days = 365, tz, probes = [], env = {}, log = () => {} } = opt;
  const start = opt.start ?? Date.now();
  const work = opt.inPlace ? opt.cwd : sandbox(opt.cwd);
  const port = opt.port || await freePort();
  const sock = process.platform === 'win32' ? `\\\\.\\pipe\\day365-${process.pid}-${port}` : path.join(os.tmpdir(), `day365-${process.pid}-${port}.sock`);
  const procs = new Map(), waiters = new Map();
  let nextId = 0, day = 0, exited = null;
  const rec = { start, days, tz, moveTime, events: [], logs: [], probes: [], stats: [], files: [], promises: [], requests: 0, work };
  const server = net.createServer((c) => {
    let buf = ''; c.setEncoding('utf8'); c.on('error', () => {});
    c.on('data', (d) => { buf += d; let i; while ((i = buf.indexOf('\n')) >= 0) { const m = JSON.parse(buf.slice(0, i)); buf = buf.slice(i + 1); if (m.type === 'hello') procs.set(c, m); else if (m.type === 'done') { waiters.get(m.re)?.(m); waiters.delete(m.re); } else { rec.events.push({ ...m, day }); if (opt.verbose) log(`[day ${day}] day365 event ${JSON.stringify(m).slice(0, 300)}`); } } });
    c.on('close', () => { procs.delete(c); for (const [k, w] of waiters) if (w.c === c) { w(null); waiters.delete(k); } });
  });
  await new Promise((ok, no) => { server.on('error', no); server.listen(sock, ok); });

  const child = spawn(command[0], command.slice(1), {
    cwd: work, stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PORT: String(port), ...env, ...(tz ? { TZ: tz } : {}), NODE_OPTIONS: `${process.env.NODE_OPTIONS || ''} --require ${JSON.stringify(PRELOAD)}`.trim(), DAY365_SOCKET: sock, DAY365_START: String(start), DAY365_REAL_START: String(Date.now()), DAY365_ALLOW_NET: (opt.allowNet || []).join(',') },
  });
  child.on('exit', (code, signal) => { exited = { code, signal, day }; });
  child.on('error', (e) => { exited = { code: -1, error: e.message, day }; });
  for (const s of ['stdout', 'stderr']) { let b = ''; child[s].setEncoding('utf8'); child[s].on('data', (d) => { b += d; const l = b.split('\n'); b = l.pop(); for (const line of l) if (line.trim()) { if (rec.logs.length < 200000) rec.logs.push({ day, s, line: line.slice(0, 500) }); if (opt.verbose) log(`[day ${day}] ${line}`); } }); }
  const call = (msg) => Promise.all([...procs.keys()].map((c) => new Promise((ok) => { const id = ++nextId; ok.c = c; waiters.set(id, ok); c.write(JSON.stringify({ ...msg, id }) + '\n'); })));

  const raw = requester(port);
  const request = async (...a) => { rec.requests++; return raw(...a); };
  const cleanup = async () => { if (!exited) { child.kill('SIGTERM'); await Promise.race([new Promise((r) => child.on('exit', r)), new Promise((r) => setTimeout(r, 3000))]); if (!exited) child.kill('SIGKILL'); } server.close(); for (const c of procs.keys()) c.destroy(); try { fs.unlinkSync(sock); } catch {} if (!opt.inPlace && !opt.keep) fs.rmSync(work, { recursive: true, force: true }); };

  try {
    rec.nativeClocks = nativeClocks(work);
    const t0 = Date.now(); let up = false;
    while (Date.now() - t0 < (opt.bootTimeout || 60000) && !exited) { const r = await raw('GET', opt.ready || '/', { timeout: 3000 }); if (r.status) { up = true; break; } await new Promise((r) => setTimeout(r, 200)); }
    if (!up) throw new Error(`The app did not answer on port ${port}. ${exited ? `It exited with code ${exited.code}.` : 'It must listen on $PORT, or pass --port.'}\n${rec.logs.slice(-15).map((l) => l.line).join('\n')}`);
    const scenario = opt.scenario ? await import(`${pathToFileURL(path.resolve(opt.scenario))}?${moveTime}`) : {};
    const ctx = { request, state: {}, control: !moveTime, get day() { return day; }, get now() { return new Date(start + (moveTime ? day : 0) * DAY); }, work, port };
    if (scenario.setup) await scenario.setup(ctx);
    const sampleEvery = Math.max(1, Math.floor(days / 24));
    const real0 = Date.now();
    for (day = 0; day <= days && !exited; day++) {
      if (scenario.day) try { await scenario.day(ctx); } catch (e) { rec.promises.push({ day, name: 'scenario', message: e.message }); }
      for (const p of probes) { const r = await request('GET', p); rec.probes.push({ day, path: p, status: r.status, ms: r.ms, error: r.error }); }
      for (const [name, fn] of Object.entries(scenario.promises || {})) try { const v = await fn(ctx); if (v !== true && v !== undefined) rec.promises.push({ day, name, message: String(v) }); } catch (e) { rec.promises.push({ day, name, message: e.message }); }
      if (exited) break;
      if (day % sampleEvery === 0 || day === days) { const st = (await call({ cmd: 'stats', gc: true })).filter(Boolean); rec.stats.push({ day, heap: st.reduce((a, s) => a + s.heap, 0), timers: st.reduce((a, s) => a + s.timers, 0) }); rec.files.push({ day, sizes: dirSizes(work) }); }
      if (day === days) break;
      if (moveTime) { const tA = Date.now(); const multi = procs.size > 1, parts = multi ? 24 : 1; for (let k = 1; k <= parts && !exited; k++) await call({ cmd: 'advance', to: start + day * DAY + (DAY * k) / parts }); if (opt.verbose) log(`[day ${day}] day365 advance took ${Date.now() - tA} ms, ${procs.size} process(es)`); }
      if (opt.progress && day % 5 === 0) opt.progress(day, days, new Date(start + day * DAY));
    }
    rec.realMs = Date.now() - real0; rec.processes = procs.size;
    if (exited) rec.exited = exited;
    if (scenario.finish) await scenario.finish(ctx);
    return rec;
  } finally { await cleanup(); }
}

export async function run(opt) {
  const { analyse } = await import('./detect.mjs');
  const year = await simulate(opt, true);
  // Nothing found? Then there is nothing to double-check.
  const control = opt.control === false || !analyse(year, null).length ? null : await simulate(opt, false);
  return { year, control, findings: analyse(year, control) };
}
