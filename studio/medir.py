from pathlib import Path
import os,sys,json
root=Path(__file__).resolve().parent
for i in range(3):
 os.chdir(root/'amostras'/str(i))
 import comparar
 comparar.ref=json.load(open('referencia.json'))
 dados={k:comparar.report(json.load(open(k+'.json'))) for k in ['notas','filtrado','revisado']}
 for k,d in dados.items(): print(i+1,k,d['com_instrumento'])
 Path('medicao.json').write_text(json.dumps(dados,indent=2))
