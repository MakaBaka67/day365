// A tiny shop with four planted bugs. Every one of them passes a normal test today.
const http = require('node:http');
const DAY = 864e5, customers = [], invoices = [], reports = [];
const mailKey = { expires: Date.now() + 90 * DAY };

const addMonth = (d) => { const n = new Date(d); n.setMonth(n.getMonth() + 1); return n; }; // bug 1: 31 Jan + 1 month = 3 March

function signup() {
  const c = { id: customers.length + 1, since: new Date(), next: addMonth(new Date()), trialEnded: false };
  customers.push(c);
  setTimeout(() => { c.trialEnded = true; }, 30 * DAY).unref(); // bug 2: longer than Node's timer limit
  return c;
}

setInterval(() => { // every hour: bill who is due
  for (const c of customers) if (c.next <= new Date()) { invoices.push({ customer: c.id, at: new Date() }); c.next = addMonth(c.next); }
}, 36e5);

setInterval(() => { // every minute: nightly report at 02:30
  const n = new Date();
  if (n.getHours() === 2 && n.getMinutes() === 30) reports.push(n); // bug 3: 02:30 does not exist on 28 March 2027
}, 6e4);

function invite() {
  if (Date.now() > mailKey.expires) throw new Error('mail provider: 401 key expired'); // bug 4: nobody renews the key
  return { sent: true };
}

http.createServer((req, res) => {
  const json = (code, body) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
  try {
    if (req.url === '/signup') return json(200, signup());
    if (req.url === '/invite') return json(200, invite());
    if (req.url === '/invoices') return json(200, { customers, invoices });
    if (req.url === '/reports') return json(200, reports);
    json(200, { ok: true });
  } catch (e) { console.error(e.message); json(500, { error: e.message }); }
}).listen(process.env.PORT);
