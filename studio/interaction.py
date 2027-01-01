from check import *
import json
with sync_playwright() as s:
 t=start(s);errors=[];t.on('pageerror',lambda e:errors.append(str(e)[:100]))
 t.goto(Path('../dist/studio.html').resolve().as_uri());t.wait_for_function('wave.length>0')
 ev=t.evaluate
 def drag(selector,x,y):
  r=t.locator(selector).first.bounding_box();m=t.mouse;m.move(r['x']+r['width']/2,r['y']+r['height']/2);m.down();m.move(x,y,steps=8);m.up();t.wait_for_timeout(150)
 drag('[data-tab="mix"]',800,350);assert ev("owner('mix').zone==='float'")
 w=ev("owner('mix').w");drag('.corner',1150,750);assert ev("owner('mix').w!=="+str(w))
 dest=t.locator('[data-tab="proj"]').first.bounding_box();drag('[data-tab="mix"]',dest['x']+32,dest['y']+8)
 assert ev("owner('mix')===owner('proj')")
 ev("reset();pick(4);isolate()");t.wait_for_function('mix.currentTime>0.1');ev('stop();seek(0);synth()');t.wait_for_function("ctx.currentTime>0.05")
 ev("stop();pick(-1)")
 t.locator('.abcjs-note').nth(1).click(force=True)
 before=ev('N().p');ev('transpose(1)');assert ev('N().p')==before+1
 ev('undo()');assert ev('N().p')==before
 ev('moveNotes(0)');assert ev('ownerNote()')==0
 ev('undo();pick(-1)')
 with t.expect_download() as dl:ev('snapshot()')
 dl.value.save_as('/tmp/ex.solano.json')
 ev('loadProject(demos[2])')
 with t.expect_file_chooser() as c:ev('reopen()')
 c.value.set_files('/tmp/ex.solano.json')
 t.wait_for_function('title===demos[0].title')
 with t.expect_download() as dl: ev('nativeSave()')
 dl.value.save_as('/tmp/test.solano')
 print('native',ev("document.querySelector('dialog').innerText.slice(0,175)"))
 ev("document.querySelector('dialog').close()")
 for i in range(3):
  ev(f'loadProject(demos[{i}])');t.wait_for_function('wave.length>0')
  ev("if(suggest())accept()")
  r=ev("Object.fromEntries(tracks.map(t=>[t.k,t.notes.map(n=>[n.a,n.b,n.p,n.c])]))")
  Path('/tmp/suggestion'+str(i)+'.json').write_text(json.dumps(r))
  for raw in [True,False]:
   ev('restoreRaw('+str(raw).lower()+')')
   for j in range(-1,6):
    ev(f'pick({j})')
    assert ev("!!document.querySelector('.sys svg,.empty')")
 ev('pick(1);splitDialog()');t.locator('#distribute').click();assert ev('current===0');ev('undo()')
 print('42 vistas, janelas e edição',errors);assert not errors
