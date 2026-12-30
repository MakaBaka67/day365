// A correct ES module app that uses many kinds of async work with real timeouts around it.
import http from 'node:http';
import fs from 'node:fs/promises';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { setTimeout as sleep } from 'node:timers/promises';
const pbkdf2 = promisify(crypto.pbkdf2), gzip = promisify(zlib.gzip);
let hours = 0, late = 0, slept = 0;
const guard = async (work) => { const t = setTimeout(() => { late++; console.error('Error: work timed out'); }, 5000); try { await work; } finally { clearTimeout(t); } };
setInterval(async () => {
  hours++;
  await guard(pbkdf2('a', 'b', 2000, 32, 'sha256'));
  await guard(gzip('x'.repeat(10000)));
  await guard(fs.readFile(new URL(import.meta.url)));
}, 36e5);
(async () => { for (;;) { await sleep(864e5); slept++; } })();
http.createServer((q, r) => r.end(JSON.stringify({ hours, late, slept, now: Date.now(), perf: performance.now(), up: process.uptime(), hr: Number(process.hrtime.bigint() / 1000000n), str: typeof Date(), inst: new Date() instanceof Date }))).listen(process.env.PORT);
