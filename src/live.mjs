// `day365 open` keeps an app open in the background, so that an agent with only a shell can travel with it.
import crypto from 'node:crypto';
import fs from 'node:fs';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { Toolbox } from './tools.mjs';

const IDLE = 30 * 60e3;
/** One open app per folder. Only this user can reach it. */
const address = () => {
  const id = crypto.createHash('sha256').update(`${os.userInfo().username}\n${process.cwd()}`).digest('hex').slice(0, 16);
  if (process.platform === 'win32') return `\\\\.\\pipe\\day365-live-${id}`;
  const dir = path.join(os.tmpdir(), `day365-live-${process.getuid()}`);
  fs.mkdirSync(dir, { mode: 0o700, recursive: true });
  const s = fs.lstatSync(dir); if (!s.isDirectory() || s.uid !== process.getuid() || s.mode & 0o077) throw new Error(`${dir} belongs to someone else`);
  return path.join(dir, `${id}.sock`);
};

const ask = (tool, args) => new Promise((ok, no) => {
  const s = net.connect(address()); let buf = '';
  s.setEncoding('utf8'); s.on('connect', () => s.write(`${JSON.stringify({ tool, args })}\n`));
  s.on('data', (d) => { buf += d; }); s.on('error', no);
  s.on('end', () => { try { const r = JSON.parse(buf); if (r.error) no(new Error(r.error)); else ok(r.value); } catch { no(new Error('The open app has gone. Open it again.')); } });
});

/** Runs in the background process. */
export function keep() {
  const box = new Toolbox({ patience: 86400 }), where = address(); let timer;
  const stop = async () => { await box.close(); server.close(); process.exit(0); };
  const rest = () => { clearTimeout(timer); timer = setTimeout(stop, IDLE); };
  const server = net.createServer({ allowHalfOpen: true }, (s) => {
    let buf = ''; s.setEncoding('utf8'); s.on('error', () => {});
    s.on('data', async (d) => {
      buf += d; if (!buf.includes('\n')) return;
      clearTimeout(timer); const { tool, args } = JSON.parse(buf); buf = '';
      let r; try { r = { value: await box.call(tool, args) }; } catch (e) { r = { error: e.message }; }
      s.end(JSON.stringify(r), () => { if (!box.apps.size) stop(); }); rest();
    });
  });
  if (process.platform !== 'win32') fs.rmSync(where, { force: true });
  server.listen(where, () => process.send?.('ready')); rest();
  for (const g of ['SIGTERM', 'SIGINT', 'SIGHUP']) process.on(g, stop);
}

export async function command(tool, args) {
  const missing = (e) => ['ENOENT', 'ECONNREFUSED'].includes(e.code);
  if (tool !== 'open_app') return ask(tool, args).catch((e) => { throw missing(e) ? new Error('No app is open in this folder. Start with: day365 open -- node server.js') : e; });
  if (await ask('logs', { last: 1 }).then(() => true, (e) => !missing(e))) throw new Error('An app is already open in this folder. Close it first: day365 close');
  const p = spawn(process.execPath, [fileURLToPath(new URL('../bin/day365.mjs', import.meta.url)), 'keep'], { detached: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc'], windowsHide: true });
  await new Promise((ok, no) => { p.once('message', ok); p.once('exit', () => no(new Error('Could not start the background process.'))); });
  p.disconnect(); p.unref();
  return ask(tool, args);
}
