import time,sys,random,subprocess,resource,json
start=time.perf_counter()
import numpy as np,torch
from demucs.pretrained import get_model
from demucs.apply import apply_model
from scipy.io.wavfile import write
random.seed(42);torch.manual_seed(42);torch.set_num_threads(2)
data=subprocess.check_output(['ffmpeg','-v','error','-f','mp3','-i',sys.argv[1],'-t','60','-ac','2','-ar','44100','-f','f32le','-'])
x=torch.tensor(np.frombuffer(data,'<f4').reshape(-1,2).T.copy())
m=get_model('htdemucs_6s').eval()
a=x.mean(0)
with torch.no_grad(): out=apply_model(m,((x-a.mean())/a.std().clamp(min=1e-7))[None],shifts=1,device='cpu',overlap=.25)[0]*a.std()+a.mean()
for k,y in zip(m.sources,out):
 write(k+'.wav',44100,y.mean(0).numpy())
 print(k,float(y.square().mean().sqrt()))
json.dump(dict(seconds=time.perf_counter()-start,cpu=time.process_time(),rssKB=resource.getrusage(resource.RUSAGE_SELF).ru_maxrss,duration=x.shape[1]/44100),open('demucs.json','w'))
