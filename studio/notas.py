import time,resource,json
start=time.perf_counter()
import numpy as np,librosa,pretty_midi as pm
from basic_pitch.inference import Model,predict,ICASSP_2022_MODEL_PATH
model=Model(ICASSP_2022_MODEL_PATH)
tracks={}; midi=pm.PrettyMIDI(initial_tempo=120)
for k,program in [('piano',0),('guitar',25),('bass',33),('other',0),('vocals',53),('drums',0)]:
 if k=='drums':
  y,sr=librosa.load('drums.wav',sr=22050)
  t=librosa.onset.onset_detect(y=np.pad(y,(2205,0)),sr=sr,units='time',hop_length=128,wait=20)
  rows=[[max(0,float(a)-.1),float(a),38,.7] for a in t]
 else:
  _,_,events=predict(k+'.wav',model)
  rows=sorted([[float(a),float(b),int(n),float(c)] for a,b,n,c,_ in events])
 tracks[k]=rows
 print(k,len(rows),flush=True)
 inst=pm.Instrument(program,is_drum=k=='drums',name=k)
 for a,b,n,c in rows:inst.notes.append(pm.Note(max(1,min(127,round(c*127))),n,a,b))
 midi.instruments.append(inst)
 if rows:
  part=pm.PrettyMIDI(initial_tempo=120);part.instruments.append(inst);part.write(k+'.mid')
midi.write('grade.mid')
json.dump(tracks,open('notas.json','w'),indent=1)
json.dump(dict(seconds=time.perf_counter()-start,cpu=time.process_time(),rssKB=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss),open('pitch.json','w'))
