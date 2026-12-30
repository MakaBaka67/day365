// Needs Docker, and downloads PostgreSQL, MySQL and MariaDB once: npm run test:database
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawn, spawnSync } from 'node:child_process';
import { run } from '../src/index.mjs';

const apps = (p = '') => fileURLToPath(new URL(`./apps/${p}`, import.meta.url));
const python = [process.env.DAY365_TEST_PYTHON, 'python3', 'python'].filter(Boolean).find((p) => spawnSync(p, ['-c', 'import asyncpg, psycopg, pymysql']).status === 0);
if (process.env.CI) assert.ok(python, 'CI must run the Python test');
const left = () => spawnSync('docker', ['ps', '-aq', '--filter', 'label=day365']).stdout.toString().trim();
const last = async (opt) => {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'd365-db-')), 'out'), f = out + '.mjs';
  fs.writeFileSync(f, `import fs from 'node:fs'; export async function finish({ request }) { fs.writeFileSync(process.env.D365_OUT, (await request('GET', '/')).text); }`);
  process.env.D365_OUT = out;
  const r = await run({ tz: 'Europe/Amsterdam', probes: ['/'], control: false, ...opt, scenario: f });
  return { ...r, s: JSON.parse(fs.readFileSync(out, 'utf8')) };
};
const calm = (r) => { assert.deepEqual(r.findings, []); assert.deepEqual(r.year.events.filter((e) => e.type === 'impatient'), []); assert.deepEqual(r.year.nativeClocks, []); };

for (const mysql of ['mysql:8.4', 'mariadb:11']) {
  test(`PostgreSQL and ${mysql} follow a Node app`, { timeout: 600000 }, async () => {
    const r = await last({ cwd: apps(), command: [process.execPath, 'databases.mjs'], days: 40, start: Date.parse('2027-01-01T12:00:00Z'), postgres: true, mysql });
    calm(r);
    assert.deepEqual(r.s.errors, []); assert.equal(r.s.late, 0, 'a timeout fired while the database was still busy');
    assert.ok(r.s.hours >= 959 && r.s.off < 2 && Math.max(...r.s.now) < 2, JSON.stringify(r.s));
    for (const n of r.s.rows) assert.ok(n >= 167 && n <= 193, `the cleanup left ${n} rows`); // a week of hours, up to a day late
    assert.equal(left(), '', 'a container was left behind');
  });
}

test('PostgreSQL and MySQL follow a Python app', { skip: python ? false : 'pip install "psycopg[binary]" asyncpg pymysql cryptography', timeout: 600000 }, async () => {
  const r = await last({ cwd: apps('py'), command: [python, 'databases.py'], days: 30, postgres: true, mysql: true });
  calm(r);
  assert.deepEqual(r.s.errors, []); assert.equal(r.s.late, 0, 'a timeout fired while the database was still busy');
  assert.ok(r.s.rounds >= 719, JSON.stringify(r.s));
  assert.deepEqual(Object.keys(r.s.off).sort(), ['asyncpg', 'psycopg', 'psycopg async', 'pymysql']);
  for (const [k, v] of Object.entries(r.s.off)) assert.ok(v < 2, `${k} was ${v} seconds off`);
});

test('an image that cannot work is refused, and nothing is left behind', { timeout: 600000 }, async () => {
  await assert.rejects(run({ cwd: apps(), command: [process.execPath, 'databases.mjs'], days: 1, postgres: 'postgres:17-alpine' }), /without -alpine/);
  assert.equal(left(), '');
});

test('--env can place the address, and a killed run takes its database along', { timeout: 600000 }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'd365-kill-'));
  fs.writeFileSync(path.join(dir, 'app.mjs'), "console.log('GOT ' + process.env.MY_DB); (await import('node:http')).createServer((q, r) => r.end('ok')).listen(process.env.PORT); setInterval(() => {}, 1000);");
  const p = spawn(process.execPath, [fileURLToPath(new URL('../bin/day365.mjs', import.meta.url)), '--postgres=postgres:17', '--env', 'MY_DB=postgresql+asyncpg://{postgres}?x=1', '--verbose', '--', process.execPath, 'app.mjs'], { cwd: dir });
  let out = ''; p.stderr.on('data', (d) => { out += d; });
  while (!/GOT .*\n/.test(out) && p.exitCode === null) await new Promise((r) => setTimeout(r, 50));
  assert.match(out, /GOT postgresql\+asyncpg:\/\/postgres:day365@127\.0\.0\.1:\d+\/day365\?x=1/);
  p.kill('SIGKILL');
  for (let i = 0; i < 100 && left(); i++) await new Promise((r) => setTimeout(r, 100));
  assert.equal(left(), '');
});
