// SQL that asks for the time, and programs started by the app, must both see the simulated date.
import http from 'node:http';
import { execFileSync, spawn } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
const js = ['-e', 'console.log(Date.now())'];
http.createServer(async (q, r) => {
  const db = new DatabaseSync(':memory:');
  db.exec("create table t(x, at default CURRENT_TIMESTAMP); create index i on t(date(x)); insert into t(x) values ('2027-01-31')");
  const sql = db.prepare("select at, datetime('now') b, date('now', '+1 day') c, unixepoch() d, typeof(unixepoch()) t, date(x, '+1 month') e from t").get();
  const sync = Date.now() - execFileSync(process.execPath, js);
  let out = ''; const p = spawn(process.execPath, js); p.stdout.on('data', (d) => { out += d; }); await new Promise((ok) => p.on('close', ok));
  r.end(JSON.stringify({ now: new Date(), sql, sync, async: Date.now() - out }));
}).listen(process.env.PORT);
