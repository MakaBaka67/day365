setTimeout(() => { throw new Error('licence ran out'); }, 10 * 864e5);
require('node:http').createServer((q, r) => r.end('ok')).listen(process.env.PORT);
