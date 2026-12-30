# The same clock through every common driver, some of which talk to the database in C.
import asyncio, json, os, threading, time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import asyncpg, psycopg, pymysql
pg, my = os.environ['DATABASE_URL'], dict(host=os.environ['MYSQL_HOST'], port=int(os.environ['MYSQL_PORT']), user='root', password=os.environ['MYSQL_PASSWORD'], database='day365')
s = dict(rounds=0, late=0, off={}, errors=[])

def note(name, seconds): s['off'][name] = max(s['off'].get(name, 0), abs(seconds - time.time()))

def hourly():
    a, b = psycopg.connect(pg, autocommit=True), pymysql.connect(**my, autocommit=True)
    while True:
        time.sleep(3600)
        try:
            note('psycopg', float(a.execute('select extract(epoch from clock_timestamp()), pg_sleep(0.01)').fetchone()[0]))
            with b.cursor() as c: c.execute('select unix_timestamp(now(3))'); note('pymysql', float(c.fetchone()[0]))
            s['rounds'] += 1
        except Exception as e: s['errors'].append(repr(e))
threading.Thread(target=hourly, daemon=True).start()

async def amain():
    a, b = await asyncpg.connect(pg), await psycopg.AsyncConnection.connect(pg, autocommit=True)
    while True:
        await asyncio.sleep(7200)
        try:
            note('asyncpg', float(await asyncio.wait_for(a.fetchval('select extract(epoch from clock_timestamp()) from pg_sleep(0.01)'), 5)))
            async def ask(): return (await (await b.execute('select extract(epoch from clock_timestamp()) from pg_sleep(0.01)')).fetchone())[0]
            note('psycopg async', float(await asyncio.wait_for(ask(), 5)))
        except asyncio.TimeoutError: s['late'] += 1
        except Exception as e: s['errors'].append(repr(e))
threading.Thread(target=lambda: asyncio.run(amain()), daemon=True).start()

class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self): b = json.dumps(s).encode(); self.send_response(200); self.send_header('content-length', str(len(b))); self.end_headers(); self.wfile.write(b)
ThreadingHTTPServer(('127.0.0.1', int(os.environ['PORT'])), H).serve_forever()
