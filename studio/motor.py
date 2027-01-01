from pathlib import Path
import json,base64,subprocess
def pacote(d,title):
 def read(k):return json.loads((d/(k+'.json')).read_text())
 def b(data):return base64.b64encode(data).decode()
 tracks=[]
 for k,name in zip(['piano','guitar','bass','drums','other','vocals'],['Piano','Violão / guitarra','Baixo','Bateria','Outros','Voz']):
  audio=subprocess.check_output(['ffmpeg','-v','error','-i',str(d/(k+'.wav')),'-b:a','96k','-f','mp3','pipe:1'])
  tracks.append(dict(k=k,name=name,src=b(audio),raw=read('notas')[k],rows=read('filtrado')[k]))
 return dict(title=title,src=b((d/'estudo.mp3').read_bytes()),tracks=tracks,duration=read('demucs')['duration'])
if __name__=='__main__':
 import sys,os,tempfile
 from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
 from threading import Lock
 lock=Lock()
 root=Path(__file__).resolve().parent
 os.environ.update(OMP_NUM_THREADS='2',MKL_NUM_THREADS='2',OPENBLAS_NUM_THREADS='1')
 class Handler(BaseHTTPRequestHandler):
  def send(self,data,typ):
   self.send_response(200)
   self.send_header('Content-Type',typ)
   self.send_header('Cache-Control','no-store')
   self.send_header('Content-Length',str(len(data)))
   self.end_headers()
   self.wfile.write(data)
  def do_GET(self):
   if self.path!='/':return self.send_error(404)
   self.send((root.parent/'dist/studio.html').read_bytes(),'text/html; charset=utf-8')
  def do_POST(self):
   if self.path!='/separar' or self.headers.get('Host')!='127.0.0.1:8787' or self.headers.get('Origin')!='http://127.0.0.1:8787' or self.headers.get('Content-Type')!='audio/mpeg':return self.send_error(403)
   size=self.headers.get('Content-Length','')
   if not size.isdigit() or not 1<=int(size)<=12582912:return self.send_error(413)
   if not lock.acquire(False):return self.send_error(429)
   try:
    with tempfile.TemporaryDirectory() as path:
     d=Path(path)
     self.connection.settimeout(30)
     (d/'estudo.mp3').write_bytes(self.rfile.read(int(size)))
     info=json.loads(subprocess.check_output(['ffprobe','-v','error','-f','mp3','-show_entries','format=duration','-of','json','estudo.mp3'],cwd=d,timeout=20))
     if not 0<float(info['format']['duration'])<=60.1:return self.send_error(413)
     for f in ['separar','notas','filtrar']:
      subprocess.run([sys.executable,str(root/(f+'.py')),'estudo.mp3'],cwd=d,check=True,timeout=600)
     self.send(json.dumps(pacote(d,'MP3')).encode(),'application/json')
   except Exception as e:
    print(type(e).__name__)
    self.send_error(422)
   finally:lock.release()
 print('Abra http://127.0.0.1:8787',flush=True)
 ThreadingHTTPServer(('127.0.0.1',8787),Handler).serve_forever()
