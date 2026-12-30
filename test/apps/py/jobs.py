# Daily jobs that daylight saving breaks, and some that are fine.
import datetime, os, threading, time
from http.server import BaseHTTPRequestHandler, HTTPServer
import socket
socket.getfqdn = lambda *a: 'localhost'  # takes half a minute on some Macs
import schedule
from apscheduler.schedulers.background import BackgroundScheduler
s = BackgroundScheduler(timezone='Europe/Amsterdam')
s.add_job(lambda: None, 'cron', hour=2, minute=30)
s.add_job(lambda: None, 'cron', hour=12)
s.add_job(lambda: None, 'cron', hour=12, second=20)
s.start()
schedule.every().day.at('10:30').do(print, 'report')
def loop():
    while True: schedule.run_pending(); time.sleep(60)
threading.Thread(target=loop, daemon=True).start()
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self): self.send_response(200); self.end_headers(); self.wfile.write(b'ok')
HTTPServer(('127.0.0.1', int(os.environ['PORT'])), H).serve_forever()
