import json,sys,pretty_midi
from scipy.optimize import linear_sum_assignment
import numpy as np
ref=json.load(open('referencia.json'))
def score(r,h,dr=False,offset=False):
 a=np.array([[abs(x[0]-y[0])<=.050 and (dr or x[2]==y[2]) and (not offset or abs(x[1]-y[1])<=max(.05,.2*(x[1]-x[0]))) for y in h] for x in r])
 tp=0
 if a.size:tp=int(a[linear_sum_assignment(~a)].sum())
 return {'ref':len(r),'det':len(h),'tp':tp,'precision':round(tp/max(1,len(h)),4),'recall':round(tp/max(1,len(r)),4),'f1':round(2*tp/max(1,len(h)+len(r)),4)}
def report(pred):
 result={k:score(r,pred.get(k,[]),k=='drums') for k,r in ref.items()}
 r=sum([v for k,v in ref.items() if k!='drums'],[]);h=sum([v for k,v in pred.items() if k!='drums'],[])
 result['ignorar_instrumento']=score(r,h)
 result['com_duracao_sem_instrumento']=score(r,h,offset=True)
 tp=sum(result[k]['tp'] for k in ('bass','guitar','piano'))
 result['com_instrumento']={'ref':len(r),'det':len(h),'tp':tp,'precision':tp/max(len(h),1),'recall':tp/len(r),'f1':2*tp/(len(r)+len(h))}
 return result
if __name__=='__main__':
 if len(sys.argv)>1:
  pred={}
  for ins in pretty_midi.PrettyMIDI(sys.argv[1]).instruments:
   k='drums' if ins.is_drum else {0:'piano',3:'guitar',4:'bass'}.get(ins.program//8,'other')
   if ins.name.lower() in ('other','vocals','outros','voz') and not ins.is_drum:k='other'
   pred.setdefault(k,[]).extend([[n.start,n.end,n.pitch] for n in ins.notes])
  print(json.dumps(report(pred),indent=2))
 else:
  for name,src in [('metricas','notas'),('auto','filtrado'),('assistido','filtrado')]:
   pred=json.load(open(src+'.json'))
   if name=='assistido':pred['piano'],pred['other']=pred['other'],pred['piano']
   json.dump(report(pred),open(name+'.json','w'),indent=2)
