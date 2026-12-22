import os
os.environ.setdefault("OPENBLAS_NUM_THREADS","1")
os.environ.setdefault("OMP_NUM_THREADS","1")
from scripts.speech_api import speak
from scripts.local_voice import gate,recognize_turn
from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
import re,json
css=''.join(f.read_text(encoding='utf8') for f in Path('.next/static').rglob('*.css'))
html='<meta charset="utf-8"><title>Kaarya AI | Local preview</title><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="icon" href="/icon.svg"><style>'+css+'</style><div id="root"></div><script src="/preview.js"></script>'
class Handler(BaseHTTPRequestHandler):
 def send(self,kind,body):
  self.send_response(200);self.send_header('Content-Type',kind);self.send_header('Cache-Control','no-store');self.end_headers();self.wfile.write(body)
 def do_GET(self):
  path=self.path.split('?')[0]
  if re.fullmatch(r'/[a-zA-Z0-9_/-]+[.](webp|svg|png|jpg)',path) and Path('public'+path).is_file():
   import mimetypes
   return self.send(mimetypes.guess_type(path)[0],Path('public'+path).read_bytes())
  if path in ['/','/setup','/login'] or path.startswith('/app'):return self.send('text/html',html.replace('</style>',Path('../studio.css').read_text(encoding='utf8')+'</style>').encode())
  if re.fullmatch(r'/studio/[a-zA-Z0-9_-]+\.(wav|webp|svg)',path) and Path('public'+path).is_file():return self.send('audio/wav' if path.endswith('.wav') else 'image/svg+xml' if path.endswith('.svg') else 'image/webp',Path('public'+path).read_bytes())
  if re.fullmatch(r'/doctor/(talk[246]\.webp|[0-9]\.wav)',path):return self.send('audio/wav' if path.endswith('.wav') else 'image/webp',Path('public'+path).read_bytes())
  if path=='/studio/listener.js':return self.send('text/javascript',Path('public/studio/listener.js').read_bytes())
  if path=='/preview.js':return self.send('text/javascript',Path('../studio.js').read_bytes())
  if path=='/icon.svg':return self.send('image/svg+xml',Path('app/icon.svg').read_bytes())
  if re.fullmatch(r'/workers/[a-z]+-[012].webp',path):return self.send('image/webp',Path('public'+path).read_bytes())
  if re.fullmatch(r'/_next/static/media/[\w.-]+\.woff2',path):return self.send('font/woff2',Path('.next'+path[6:]).read_bytes())
  if path=='/api/reports':return self.send('application/json',b'{"next":null}')
  self.send_error(404)
 def do_POST(self):
  if self.headers.get("Origin")!="http://127.0.0.1:4186":return self.send_error(403)
  if self.path=="/local-speech":return speak(self)
  if self.path=='/local-transcript':
   length=int(self.headers.get('Content-Length','0'))
   if self.headers.get('Origin')!='http://127.0.0.1:4186' or not 44<length<2500000 or self.headers.get('Content-Type')!='audio/wav':return self.send_error(400)
   raw=self.rfile.read(length)
   if len(raw)!=length:return self.send_error(400)
   # Wait for a cancelled recognition call to release the shared encoder.
   if not gate.acquire(timeout=18):return self.send_error(429)
   try:
    words=recognize_turn(raw,self.headers.get("X-Language","auto"))
    return self.send("application/json",json.dumps(words).encode())
   finally:gate.release()
  if self.path in ('/api/logout','/api/account'):
   self.send_response(303);self.send_header('Location','/setup');self.end_headers();return
  if self.path=='/api/reports':
   task=json.loads(self.rfile.read(int(self.headers['Content-Length'])))['task']
   task.update(state='Expert Review',sharedVersion='preview')
   return self.send('application/json',json.dumps(dict(task=task)).encode())
  self.send_error(404)
from scripts.neural import synthesize
from threading import Thread
def prepare():
 for speaker in ("Zira",):
  synthesize("Hi there.","en",speaker)

 from scripts.local_voice import prepare_whisper
 with gate:
  import scripts.local_voice as asr
  if asr.model is None:prepare_whisper()
  # Prime the encoder and decoder with a generated tone, never a worker recording.
  import io,wave,math,struct
  buf=io.BytesIO()
  with wave.open(buf,"wb") as w:
   w.setparams((1,2,16000,0,"NONE","NONE"))
   w.writeframes(b"".join(struct.pack("<h",int(1800*math.sin(i*.14))) for i in range(6400)))
  recognize_turn(buf.getvalue(),"en")
  print("Local speech ready",flush=True)
Thread(target=prepare,daemon=True).start()
ThreadingHTTPServer(('127.0.0.1',4186),Handler).serve_forever()
