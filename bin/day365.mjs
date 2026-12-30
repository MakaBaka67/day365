#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { run } from '../src/runner.mjs';

const help = `day365: fast-forward your Node or Python app through a year and see what breaks.

  day365 [options] -- node server.js
  day365 [options] -- python app.py
  day365 demo         see it work on a small shop with four planted bugs
  day365 init         write a day365.scenario.mjs to fill in

  --probe <path>      page to visit every simulated day (repeatable, default /)
  --scenario <file>   daily user actions and promises to check
                      (default: day365.scenario.mjs, if it exists)
  --days <n>          how far to go (default 365)
  --start <date>      first simulated day (default now)
  --tz <zone>         time zone, e.g. Europe/Amsterdam (default: yours)
  --port <n>          port the app listens on, if it ignores $PORT
  --ready <path>      path that shows the app is up (default /)
  --postgres[=image]  give the app an empty PostgreSQL on simulated time, in
                      $DATABASE_URL. Needs Docker. Default image: postgres:17
  --mysql[=image]     the same with MySQL or MariaDB, for example mariadb:11
  --env K=V           extra environment variable (repeatable). {postgres} and
                      {mysql} stand for user:password@host:port/name
  --allow-net <host>  let the app reach this host (default: only this machine)
  --no-control        skip the control run
  --in-place          use the real folder instead of a copy. Changes your data.
  --json              machine-readable output for agents
  --verbose           show the app's own output

Exit code: 0 nothing broke, 1 something broke, 2 could not run.`;

const argv = process.argv.slice(2), cut = argv.indexOf('--'), own = cut < 0 ? argv : argv.slice(0, cut), command = cut < 0 ? [] : argv.slice(cut + 1);
const o = { cwd: process.cwd(), command, probes: [], env: {}, allowNet: [], tz: Intl.DateTimeFormat().resolvedOptions().timeZone };
const fail = (m) => { console.error(`day365: ${m}`); process.exit(2); };
let json = false;
const here = (p) => fileURLToPath(new URL(p, import.meta.url));
if (own[0] === 'init') {
  if (fs.existsSync('day365.scenario.mjs')) fail('day365.scenario.mjs already exists');
  fs.copyFileSync(here('../src/template.mjs'), 'day365.scenario.mjs');
  console.log('Wrote day365.scenario.mjs. Fill in what your users do, then run: npx day365 -- node server.js (or python app.py)');
  process.exit(0);
}
if (own[0] === 'demo') {
  own.shift();
  Object.assign(o, { cwd: here('../demo'), scenario: here('../demo/scenario.mjs'), start: Date.parse('2027-01-01T12:00:00Z'), tz: 'Europe/Amsterdam', probes: ['/invite'] });
  command.splice(0, command.length, process.execPath, 'shop.cjs');
}
for (let i = 0; i < own.length; i++) {
  const a = own[i], v = () => own[++i] ?? fail(`${a} needs a value`);
  if (a === '-h' || a === '--help') { console.log(help); process.exit(0); }
  else if (a === '--probe') o.probes.push(v());
  else if (a === '--scenario') o.scenario = path.resolve(v());
  else if (a === '--days') o.days = +v() || fail('--days must be a number');
  else if (a === '--start') { o.start = Date.parse(v()); if (Number.isNaN(o.start)) fail('--start is not a date'); }
  else if (a === '--tz') { o.tz = v(); try { new Intl.DateTimeFormat('en', { timeZone: o.tz }); } catch { fail(`unknown time zone ${o.tz}`); } }
  else if (a === '--port') o.port = +v();
  else if (a === '--ready') o.ready = v();
  else if (a === '--env') { const [k, ...r] = v().split('='); o.env[k] = r.join('='); }
  else if (/^--(postgres|mysql)(=.+)?$/.test(a)) { const [, k, image] = /^--(\w+)(?:=(.+))?$/.exec(a); o[k] = image || true; }
  else if (a === '--allow-net') o.allowNet.push(v());
  else if (a === '--no-control') o.control = false;
  else if (a === '--in-place') o.inPlace = true;
  else if (a === '--json') json = true;
  else if (a === '--verbose') { o.verbose = true; o.log = (l) => console.error(l); }
  else fail(`unknown option ${a}. Try --help`);
}
if (!command.length) { console.log(help); process.exit(2); }
if (!o.scenario && fs.existsSync('day365.scenario.mjs')) o.scenario = path.resolve('day365.scenario.mjs');
if (!o.probes.length && !o.scenario) o.probes.push('/');
const tty = process.stderr.isTTY && !json;
o.note = (m) => console.error(`  ${m}`);
if (tty) o.progress = (d, n, date) => process.stderr.write(`\r  day ${String(d).padStart(3)} of ${n}  ${date.toISOString().slice(0, 10)} `);
try {
  const { year, control, findings } = await run(o);
  if (tty) process.stderr.write('\r' + ' '.repeat(40) + '\r');
  const broke = findings.some((f) => f.level === 'break');
  const blocked = [...new Set(year.events.filter((e) => e.type === 'blocked').map((e) => e.host))];
  if (json) console.log(JSON.stringify({ ok: !broke, days: year.days, tz: year.tz, requests: year.requests, realSeconds: +(year.realMs / 1000).toFixed(1), blockedHosts: blocked, databaseClockFiles: year.nativeClocks, controlRun: !!control, findings }, null, 2));
  else {
    const c = (n, s) => (process.stdout.isTTY ? `\x1b[${n}m${s}\x1b[0m` : s), mark = { break: c(31, 'BREAKS'), warn: c(33, 'WARN  '), info: c(36, 'ASK   ') };
    console.log(`\n  ${year.exited ? year.exited.day : year.days} days in ${(year.realMs / 1000).toFixed(1)} seconds${year.requests ? `, ${year.requests} requests` : ''}, time zone ${year.tz}\n`);
    for (const f of findings) { console.log(`  day ${String(f.day).padStart(3)}  ${f.date}  ${mark[f.level]}  ${f.title}`); if (f.detail) for (const l of f.detail.split('\n').slice(0, 5)) console.log(`                            ${l}`); }
    if (!findings.length) console.log('  Nothing broke.');
    if (blocked.length) console.log(`\n  Blocked outside hosts: ${blocked.join(', ')}`);
    if (year.nativeClocks.length) console.log(`\n  Not simulated: these files ask the database for the time, and it answers with today. For PostgreSQL or MySQL, try --postgres or --mysql.\n    ${year.nativeClocks.join('\n    ')}`);
    if (year.tz === 'UTC') console.log('\n  UTC has no daylight saving. Try --tz Europe/Amsterdam or your users\' zone.');
    console.log();
  }
  process.exit(broke ? 1 : 0);
} catch (e) { fail(e.message); }
