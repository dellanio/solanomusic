import json,pretty_midi as pm,numpy as np
from scipy.io.wavfile import read
raw=json.load(open('notas.json'))
power={k:float(np.sqrt(np.mean(read(k+'.wav')[1]**2))) for k in raw}
out={};grade=pm.PrettyMIDI(initial_tempo=120)
for k,rows in raw.items():
 kept=[]
 for a,b,n,c in rows:
  if power[k]<max(power.values())*.05 or c<.5 or (k=='guitar' and n<40):continue
  prev=next((x for x in reversed(kept) if x[2]==n and a-x[1]<=.08),None)
  if prev and k!='drums':prev[1]=max(prev[1],b)
  else:kept.append([a,b,n,c])
 out[k]=kept
 ins=pm.Instrument({'bass':33,'piano':0,'guitar':25,'vocals':53,'drums':0,'other':0}[k],is_drum=k=='drums',name=k)
 for a,b,n,c in kept:ins.notes.append(pm.Note(max(1,min(127,int(c*127))),n,a,b))
 grade.instruments.append(ins)
 if kept:
  one=pm.PrettyMIDI(initial_tempo=120);one.instruments.append(ins);one.write(k+'-limpo.mid')
grade.write('filtrado.mid')
json.dump(out,open('filtrado.json','w'),indent=1)
json.dump(power,open('energia.json','w'))
