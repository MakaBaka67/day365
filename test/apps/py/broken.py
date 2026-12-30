# A key that expires, a thread that dies, a loop that waits by looking at the clock, a call to the outside.
import os, threading, time, urllib.request
from http.server import BaseHTTPRequestHandler, HTTPServer
import socket
socket.getfqdn = lambda *a: 'localhost'  # takes half a minute on some Macs
start = time.time()
def licence(): time.sleep(10.5 * 86400); raise ValueError('licence ran out')
threading.Thread(target=licence, name='licence').start()
def spin():
    while True:
        t = time.time()
        while time.time() < t + 0.5: pass
        time.sleep(5 * 86400)
threading.Thread(target=spin, daemon=True).start()
class H(BaseHTTPRequestHandler):
    def log_message(self, *a): pass
    def do_GET(self):
        body = b'ok'
        if self.path == '/out':
            try: urllib.request.urlopen('http://example.com', timeout=5); body = b'reached'
            except OSError as e: body = str(e).encode()
        self.send_response(500 if time.time() > start + 20 * 86400 else 200); self.end_headers(); self.wfile.write(body)
HTTPServer(('127.0.0.1', int(os.environ['PORT'])), H).serve_forever()
