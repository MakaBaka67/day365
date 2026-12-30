const http = require('node:http'), fs = require('node:fs'), cron = require('node-cron'), { Cron } = require('croner');
cron.schedule('30 2 * * *', () => {}, { timezone: 'Europe/Amsterdam' });
cron.schedule('0 12 * * *', () => {}, { timezone: 'Europe/Amsterdam' });
let croner = 0; new Cron('0 5 * * *', { timezone: 'Europe/Amsterdam' }, () => { croner++; });
let ages = null;
setTimeout(() => { fs.writeFileSync('note.txt', 'x'); setTimeout(() => { ages = (Date.now() - fs.statSync('note.txt').mtimeMs) / 864e5; }, 3 * 864e5); }, 5 * 864e5);
http.createServer((q, r) => {
  if (q.url === '/out') return fetch('http://example.com').then(() => r.end('reached'), (e) => r.end(String(e.cause && e.cause.code)));
  r.end(JSON.stringify({ croner, ages }));
}).listen(process.env.PORT);
