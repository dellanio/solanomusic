from check import *
import sys,time,json
with sync_playwright() as s:
 t=start(s);errs=[];t.on('pageerror',lambda e:errs.append(str(e)[:120]))
 t.goto('http://127.0.0.1:8787/' if 'server' in sys.argv else Path('../dist/studio.html').resolve().as_uri())
 def ev(x):return t.evaluate(x)
 def click(x):t.locator(x).first.click()
 def wait():t.wait_for_function('wave.length>0')
 wait()
 if 'file' in sys.argv or 'server' in sys.argv:
  click('.share');t.set_input_files('#file','amostras/0/estudo.mp3');startTime=time.time();click('#start')
  t.wait_for_function("!document.querySelector('dialog').open||!document.querySelector('#start').disabled",timeout=180000)
  print('import',round(time.time()-startTime,1),ev("[title,tracks.map(t=>t.notes.length),bpm,document.querySelector('#notice')?.textContent]"),flush=True)
  assert ev("title==='estudo'")
 else:
  for i in range(3):
   ev(f'loadProject(demos[{i}])');wait()
   print(i,ev('[bpm,barCount(),suggest()?.rows.length,tracks.map(t=>t.notes.length),all(".abcjs-note:not([data-start])").length]'))
   if ev('!!suggest()'):
    ev('accept()');print(ev('tracks.map(t=>t.notes.length)'));ev('undo()')
   ev('pick(1)');t.locator('.abcjs-note').nth(2).click(force=True)
   print('clicked',ev('[selected,N().a,ownerNote(),origin]'))
   ev('pick(-1)')
   Path('/tmp/st'+str(i)+'.xml').write_text(ev('xml()'))
   Path('/tmp/st'+str(i)+'.mid').write_bytes(bytes(ev('Array.from(midi())')))
   print(ev('Solano.convert(midi(true),title).then(r=>r.report.result).catch(e=>e.message.slice(0,130))'))
  ev('loadProject(demos[0])');t.set_viewport_size({'width':390,'height':844});t.wait_for_timeout(300);t.screenshot(path='/tmp/mb.png')
 print('errs',errs);assert not errs
