// Hourly rows in PostgreSQL and MySQL, a weekly cleanup in SQL, and a short timeout around every query.
import http from 'node:http';
import pg from 'pg';
import mysql from 'mysql2/promise';
const p = new pg.Pool({ connectionString: process.env.DATABASE_URL }), m = mysql.createPool(process.env.MYSQL_URL + '?timezone=Z');
p.on('error', () => {});
await p.query('create table t(id serial, at timestamptz default CURRENT_TIMESTAMP)');
await m.query('create table t(id int primary key auto_increment, at timestamp default current_timestamp, seen timestamp null on update current_timestamp)');
let late = 0, off = 0, hours = 0; const errors = [];
const soon = (q) => new Promise((ok, no) => { const t = setTimeout(() => { late++; }, 5000); q.then(ok, no).finally(() => clearTimeout(t)); });
const look = async () => {
  const [a] = (await soon(p.query('select now() n, clock_timestamp() c, pg_sleep(0.001)'))).rows, [[b]] = await soon(m.query('select now(3) n, sysdate(3) c'));
  return [a.n, a.c, b.n, b.c].map((d) => Math.abs(d - Date.now()) / 1000);
};
setInterval(async () => {
  try {
    hours++;
    await soon(p.query('insert into t default values')); await soon(m.query('insert into t() values ()'));
    off = Math.max(off, ...await look());
  } catch (e) { errors.push(e.message); }
}, 36e5);
setInterval(async () => {
  try { await soon(p.query("delete from t where at < now() - interval '7 days'")); await soon(m.query('delete from t where at < now() - interval 7 day')); } catch (e) { errors.push(e.message); }
}, 864e5);
http.createServer(async (q, r) => {
  try {
    const rows = [Number((await p.query('select count(*) n from t')).rows[0].n), (await m.query('select count(*) n from t'))[0][0].n];
    r.end(JSON.stringify({ rows, hours, late, off, errors, now: await look() }));
  } catch (e) { console.error(e); r.statusCode = 500; r.end(); }
}).listen(process.env.PORT);
