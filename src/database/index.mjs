// A throwaway PostgreSQL, MySQL or MariaDB in Docker that follows the simulated clock. Your own database is not touched.
import net from 'node:net';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const KINDS = {
  postgres: {
    name: 'PostgreSQL', image: 'postgres:17', port: 5432, scheme: 'postgresql', user: 'postgres',
    setup: { POSTGRES_PASSWORD: 'day365', POSTGRES_DB: 'day365' },
    fast: ['-c', 'fsync=off', '-c', 'synchronous_commit=off', '-c', 'full_page_writes=off'], // nobody keeps this data
    hello: Buffer.from([0, 0, 0, 8, 4, 210, 22, 47]), answered: (d) => d[0] === 0x4e || d[0] === 0x53, // "do you speak TLS?" yes or no
    env: (p) => ({ PGHOST: '127.0.0.1', PGPORT: p, PGUSER: 'postgres', PGPASSWORD: 'day365', PGDATABASE: 'day365' }),
  },
  mysql: {
    name: 'MySQL', image: 'mysql:8.4', port: 3306, scheme: 'mysql', user: 'root',
    setup: { MYSQL_ROOT_PASSWORD: 'day365', MYSQL_DATABASE: 'day365' },
    fast: ['--skip-log-bin', '--innodb-flush-log-at-trx-commit=0'],
    answered: (d) => d[4] === 10, // the greeting of a server that is ready
    // The first login needs TLS or a key. After one, MySQL remembers the password and takes every driver.
    login: ['mysql', '-h127.0.0.1', '-uroot', '-pday365', '-e', 'select 1'],
    env: (p) => ({ MYSQL_HOST: '127.0.0.1', MYSQL_PORT: p, MYSQL_USER: 'root', MYSQL_PASSWORD: 'day365', MYSQL_DATABASE: 'day365' }),
  },
};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const docker = (...args) => new Promise((ok, no) => {
  const p = spawn('docker', args, { stdio: ['ignore', 'pipe', 'pipe'] }); let out = '', err = '';
  p.stdout.on('data', (d) => { out += d; }); p.stderr.on('data', (d) => { err += d; });
  p.on('error', () => no(new Error('--postgres and --mysql need Docker, and the docker command was not found.')));
  p.on('close', (code) => (code ? no(new Error(`docker ${args[0]} failed. Is Docker running?\n${(err || out).trim().split('\n').slice(-12).join('\n')}`)) : ok(out.trim())));
});

/** Ask once: does the server itself answer? The port of a container is open long before that. */
const ready = (kind, port) => new Promise((ok) => {
  const s = net.connect(port, '127.0.0.1', () => { if (kind.hello) s.write(kind.hello); });
  const end = (v) => { s.destroy(); ok(v); };
  s.setTimeout(2000, () => end(false)); s.on('error', () => end(false)); s.on('close', () => ok(false)); s.on('data', (d) => end(kind.answered(d)));
});

const built = new Map(); // the run and the control run use the same image
async function build(image, log) {
  if (!built.has(image)) {
    log(`Preparing ${image} with a clock that can move. The first time takes a minute or two.`);
    built.set(image, (async () => {
      const id = (await docker('build', '-q', '--build-arg', `IMAGE=${image}`, fileURLToPath(new URL('.', import.meta.url)))).split('\n').pop();
      return { id, ...JSON.parse(await docker('image', 'inspect', '-f', '{"entry":{{json .Config.Entrypoint}},"cmd":{{json .Config.Cmd}}}', id)) };
    })());
  }
  return built.get(image);
}

/** Start one database. `which` is 'postgres' or 'mysql', `image` an image name or true for the usual one. */
export async function startDatabase(which, image, ahead, log = () => {}) {
  const kind = KINDS[which], from = typeof image === 'string' ? image : kind.image;
  const { id, entry, cmd } = await build(from, log);
  const setup = Object.entries({ ...kind.setup, DAY365_AHEAD: Math.round(ahead) }).flatMap(([k, v]) => ['-e', `${k}=${v}`]);
  const box = await docker('run', '-d', '--rm', '--label', 'day365', '-p', `127.0.0.1::${kind.port}`, '-p', '127.0.0.1::3650', ...setup, '--entrypoint', '/day365/clock', id, ...(entry || []), ...(cmd || []), ...kind.fast);
  let clock, stopping = false;
  const db = { which, name: kind.name, lost: false };
  db.stop = async () => { stopping = true; clock?.destroy(); await docker('rm', '-f', '-v', box).catch(() => {}); };
  try {
    const at = async (p) => Number((await docker('port', box, String(p))).split('\n')[0].split(':').pop());
    const port = await at(kind.port); db.clockPort = await at(3650);
    // This connection owns the container: when Day365 goes away, however that happens, the database stops.
    clock = net.connect(db.clockPort, '127.0.0.1'); clock.setNoDelay(true); clock.setEncoding('utf8');
    clock.on('error', () => {}); clock.on('close', () => { db.lost = !stopping; });
    db.set = (ms) => new Promise((ok, no) => {
      const gone = () => no(new Error(`The ${kind.name} container stopped.`));
      if (clock.destroyed) return gone();
      clock.once('close', gone); clock.once('data', () => { clock.off('close', gone); ok(); });
      clock.write(`=${Math.round(ms)}\n`);
    });
    await db.set(ahead);
    const t0 = Date.now();
    while (!await ready(kind, port)) {
      if (db.lost || Date.now() - t0 > 180000) throw new Error(`${from} did not start.\n${await docker('logs', '--tail', '15', box).catch(() => '')}`.trim());
      await sleep(200);
    }
    if (kind.login) await docker('exec', box, ...kind.login).catch(() => {}); // MariaDB has no such command and does not need it
    db.port = port; db.address = `${kind.user}:day365@127.0.0.1:${port}/day365`; db.url = `${kind.scheme}://${db.address}`;
    db.env = { ...kind.env(String(port)), DB_HOST: '127.0.0.1', DB_PORT: String(port), DB_USER: kind.user, DB_USERNAME: kind.user, DB_PASSWORD: 'day365', DB_NAME: 'day365', DB_DATABASE: 'day365', [`${which.toUpperCase()}_URL`]: db.url, DATABASE_URL: db.url };
    return db;
  } catch (e) { await db.stop(); throw e; }
}
