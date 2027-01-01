# Estudo original de quatro compassos, sem gravação de terceiros.
import fluidsynth as fs,numpy as np,json,subprocess
from scipy.io.wavfile import write
R=44100
ref={'piano':[],'guitar':[],'bass':[],'drums':[]}
for i,n in enumerate([65,69,72,67,74,72,70,64,62,67,71,69,67,64,65,62]):
 ref['piano'].append([i*.5,i*.5+.39,n])
 if i%2==0: ref["piano"].append([i*.5,i*.5+.37,n-4])
for i,n in enumerate([53,52,50,49,48,55,53,50]):
 ref['guitar'].append([i+.25,i+.84,n+7])
 ref['bass'].append([i,i+.78,n-12])
for i in range(16):
 ref['drums'].append([i*.5,i*.5+.1,36 if i%2==0 else 38])
json.dump(ref,open('referencia.json','w'),indent=1)
mix=0
for j,(k,seq) in enumerate(ref.items()):
 f=fs.Synth(samplerate=R,gain=.7)
 s=f.sfload('/usr/share/sounds/sf2/TimGM6mb.sf2')
 f.program_select(0,s,128 if j==3 else 0,[1,24,34,0][j])
 actions=sorted([(a,n,1) for a,b,n in seq]+[(b,n,0) for a,b,n in seq]+[(8.3,0,-1)])
 pos=0; chunks=[]
 for t,n,on in actions:
  end=round(t*R)
  if end>pos:chunks.append(f.get_samples(end-pos))
  pos=end
  if on==1:f.noteon(0,n,98)
  if on==0:f.noteoff(0,n)
 a=np.concatenate(chunks).reshape(-1,2).astype(float)
 f.delete()
 a=a/abs(a).max()*[.68,.63,.75,.85][j]
 mix+=a
write('mix.wav',R,(mix/abs(mix).max()*30000).astype('int16'))
subprocess.run(['ffmpeg','-loglevel','error','-y','-i','mix.wav','-b:a','192k','estudo.mp3'],check=True)
