from pathlib import Path
from reportlab.pdfgen.canvas import Canvas
from reportlab.lib.pagesizes import A4
from reportlab.lib import colors
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.lib.styles import ParagraphStyle
from reportlab.platypus import Paragraph
from reportlab.lib.utils import ImageReader
from xml.sax.saxutils import escape
from collections import OrderedDict
import io,re,json,fitz,math
W,H=A4
from plano import HERE, OUTPUT, pages_text
OUTPUT.mkdir(parents=True, exist_ok=True)
out=str(OUTPUT/'solanomusic-especificacao.pdf')
c=Canvas(out,pagesize=A4,pageCompression=1,invariant=1)
c.setTitle('solanomusic | Especificação do editor de partituras online')
c.setAuthor('solanomusic · Pesquisa e produto')
for f,path in [('I','inter/Inter_400Regular'),('B','inter/Inter_700Bold'),('L','lora/Lora_400Regular'),('LB','lora/Lora_700Bold')]:
 pdfmetrics.registerFont(TTFont(f,str(HERE/'fontes'/(path+'.ttf'))))
pdfmetrics.registerFontFamily('I',normal='I',bold='B',italic='I',boldItalic='B')
def data(fname):return [s.split('|') for s in (HERE/fname).read_text(encoding='utf-8').strip().splitlines() if s]
refs=data('referencias.txt'); videos=data('videos.txt'); comments=data('comentarios.txt')
catalog=json.loads((HERE/'catalogo.json').read_text(encoding='utf-8'))
def timeurl(t):
 a=0
 for n in t.split(':'):a=a*60+int(n)
 return '&t='+str(a)+'s'
links={r[0]:r[3] for r in refs}
vidlinks={r[0]:'https://www.youtube.com/watch?v='+r[1] for r in videos}
for k,b,d,n,t,g in videos:links[k]=vidlinks[k]+(timeurl(t.split(',')[0]) if ':' in t else '')
for k,v,l,q,r in comments:links[k]=vidlinks[v]+'&lc='+l
pages=[]
for page in re.split(r'^@',pages_text,flags=re.M)[1:]:
 s=[x.strip() for x in page.strip().splitlines() if x.strip()]
 cat,title,desc=s.pop(0).split('|')
 pages.append((cat,title,desc,s))
def parse(lines):
 blocks=[];rows=None
 for s in lines:
  if s.startswith('|'):
   r=s[1:].split('|')
   if re.match(r'^\d+ \d+',r[0]):
    rows=[r[1:]];blocks.append(('tbl',list(map(int,r[0].split())),rows))
   else:
    assert len(r)==len(rows[0]),s
    rows.append(r)
  elif s.startswith('## '):blocks.append(('head',s[3:]))
  elif s.startswith('^'):blocks.append(('box',*s[1:].split('|')))
  elif s=='!bars':blocks.append(('bars',))
  elif s=='!export':blocks.append(('export',))
  elif s in ('!mock','!paleta'):blocks.append((s[1:],))
  elif s.startswith('!cat'):
   k=int(s[-1])*6
   for d in catalog[k:k+6]:blocks.append(('cat',d))
  elif s.startswith('!ref'):
   k=int(s[-1])*15
   for r in refs[k:k+15]:blocks.append(('ref',*r))
  elif s=='!comments':
   rs=[['Fonte','Relato ou dúvida','Resposta proposta']]
   for key,v,l,q,r in comments:rs.append([f'[{key}]\n[{v}]',q,r])
   blocks.append(('tbl',[13,37,50],rs))
  elif s.startswith('!videos'):
   first=s=='!videos1'
   rs=[['Live' if first else 'Canal e vídeo','Trechos','Observação e aplicação']]
   for key,vid,dt,name,times,desc in (videos[:9] if first else videos[9:]):
    tm='   '.join('{'+key+'~'+t+'}' for t in times.split(', ')) if ':' in times else 'Início'
    rs.append([f'[{key}] {name}\n{dt}',tm,desc])
   blocks.append(('tbl',[20,22,58] if first else [33,20,47],rs))
  else:blocks.append(('txt',s))
 return blocks
green='#00695E';muted='#475F60';ink='#123536';black='#243A3D';bg='#ECF6F3';white='#FFFFFF';line='#CADDD9';org='#9D400F';mint='#A6F0D8';paper='#F6F9F8'
X=41;A=W-2*X
def col(s):return colors.HexColor(s)
def txt(x,y,s,size=10,font='I',color=ink,align='left'):
 c.setFont(font,size);c.setFillColor(col(color));getattr(c,{'left':'drawString','right':'drawRightString','center':'drawCentredString'}[align])(x,H-y,s)
def rect(x,y,w,h,color):
 c.setFillColor(col(color));c.rect(x,H-y-h,w,h,fill=1,stroke=0)
def rule(x,y,w,color=line,h=.6):
 c.setStrokeColor(col(color));c.setLineWidth(h);c.line(x,H-y,x+w,H-y)
def taglink(url,s):return '<a href="'+escape(url)+'" color="'+green+'"><b>'+s+'</b></a>'
def rich(s):
 s=escape(s).replace('\n','<br/>')
 s=re.sub(r'\*\*(.*?)\*\*',r'<b>\1</b>',s)
 s=re.sub(r'\[([A-Z]\d{1,3})\]',lambda m:taglink(links[m[1]],m[0]),s)
 s=re.sub(r'\{(Y\d+)~([\d:]+)\}',lambda m:taglink(vidlinks[m[1]]+timeurl(m[2]),m[2]),s)
 return s
def pr(s,w,f=10,font='I',cl=black,lh=1.39):
 o=Paragraph(rich(s),ParagraphStyle('a',fontName=font,fontSize=f,leading=lh*f,textColor=col(cl),spaceBefore=0,spaceAfter=0,splitLongWords=True,allowOrphans=1,allowWidows=1))
 h=o.wrap(w,2000)[1]
 return o,h
def put(p,x,y):
 o,h=p;o.drawOn(c,x,H-y-h)
def logo(x,y,light=False,sc=1):
 color=mint if light else green
 c.setLineCap(1);c.setLineWidth(2.15*sc)
 for j,ht in enumerate([7,13,19,10,5]):
  c.setStrokeColor(col(color));xx=x+4.3*sc*j;yy=H-y+4*sc
  c.line(xx,yy-ht*.5*sc,xx,yy+ht*.5*sc)
 txt(x+24*sc,y,'solanomusic',13*sc,'B',white if light else ink)
def base(p,cat):
 logo(X,33)
 txt(W-X,32,'ESPECIFICAÇÃO DE PRODUTO     /     '+cat.upper(),8.5,'B',green,'right')
 rule(X,47,A)
 rule(X,H-43,A)
 txt(X,H-24,'solanomusic    /    Edição 2.0     •     27 dez 2026',8.4,'I',muted)
 txt(W-X-64,H-24,'Índice',8.4,'B',green,'right')
 c.linkRect('', 'indice',(W-X-110,17,W-X-56,39),relative=0,thickness=0)
 txt(W-X,H-24,f'{p:02}  /  {len(pages)+2}',8.5,'B',ink,'right')
def bookmark(idx,name,level=0):
 c.bookmarkPage(idx);c.addOutlineEntry(name,idx,level=level,closed=False)
def cover():
 bookmark('inicio','solanomusic')
 rect(0,0,W,H,ink)
 logo(X+3,63,True,1.5)
 txt(W-X,62,'PRODUTO   /   02',9,'B',mint,'right')
 rule(X,90,A,'#426665')
 txt(X,147,'PESQUISA, INTERFACE E ENGENHARIA',10,'B',mint)
 for i,t in enumerate(['Editor de partituras','online']):txt(X,214+59*i,t,47,'LB',white)
 for i,t in enumerate(['Preparar a aula, adaptar o repertório e','entregar as partes para o ensaio.']):txt(X+1,322+24*i,t,16,'I','#D9EAE6')
 c.saveState()
 for k in range(15):
  c.setLineWidth(.72 if k%5!=4 else 1.1);c.setStrokeColor(col(['#73C1B5','#A6F0D8','#4F9D93'][k//5]))
  dy=(k//5)*45+(k%5)*9
  p=c.beginPath();p.moveTo(-8,H-464-dy*.8)
  p.curveTo(168,H-320-dy,343,H-692+dy*.3,W+10,H-404-dy)
  c.drawPath(p)
 for x,y,rad,co in [(88,456,8,mint),(351,546,10,'#F6B97E'),(474,512,6,mint)]:
  c.setFillColor(col(co));c.circle(x,H-y,rad,stroke=0,fill=1)
 c.restoreState()
 nums=[('08','ofertas comparadas'),('16','vídeos de 6 canais'),('63','tarefas com aceite')]
 for j,(n,t) in enumerate(nums):
  x=X+j*176;txt(x,682,n,30,'L',mint);txt(x,705,t,10.5,'I',white)
 rule(X,747,A,'#426665')
 txt(X,776,'ESPECIFICAÇÃO FUNCIONAL E TÉCNICA',8.8,'B',mint)
 txt(W-X,776,'27 DE DEZEMBRO DE 2026',8.8,'B',white,'right')
 c.showPage()
def toc():
 bookmark('indice','Índice')
 base(2,'Guia de leitura')
 txt(X,98,'Índice',32,'LB')
 txt(X,126,'Selecione um tema para abrir a seção. As referências em verde levam às fontes.',11,'I',muted)
 y=150
 groups=OrderedDict()
 for k,(cat,t,d,_) in enumerate(pages):groups.setdefault(cat,[]).append((k+3,t))
 hints=['Público inicial, auditoria e critérios de decisão','Encore, Finale e seis referências complementares','Oito ofertas, formatos, login e Drive','Recorrência, capítulos e comentários de músicos','Relatos literais e limites das fontes','Fluxos, estilo visual, paletas e simulações','Tempo, forma, polifonia, harmonia e letra','Catálogo aberto, escrita e som real','Partes, ensaio, formatos e migração','Firebase, Drive, bibliotecas e modelo de edição','Seis entregas e 63 tarefas verificáveis','22 testes e métricas do piloto','194 perfis de instrumento em 24 grupos','Documentação, bibliotecas e avaliações']
 assert len(hints)==len(groups)
 for (cat,ls),desc in zip(groups.items(),hints):
  start,end=ls[0][0],ls[-1][0]
  rule(X,y,A);txt(X,y+17,cat,12,'B');txt(X,y+32,desc,9.6,'I',muted)
  txt(W-X,y+23,str(start).zfill(2)+(f' – {end:02}' if end!=start else ''),12,'B',green,'right')
  c.linkRect('','p'+str(start),(X,H-y-41,W-X,H-y),thickness=0)
  y+=43
 txt(X,769,'P0  Lançamento       /       P1  Expansão       /       P2  Pesquisa',10,'B',green)
 c.showPage()
def bar(y,s,draw):
 b=[('Som ausente ou instável',5,'#03, #09, #10, #11, #12'),('Falha de abertura ou fechamento inesperado',4,'#02, #04, #10, #11'),('Tablatura',3,'#07, #09, #10'),('Anacruse após iniciar a obra',2,'#03, #10')]
 for i,(name,n,nums) in enumerate(b):
  if draw:
   txt(X,y+11*s,name,10.2*s,'B',ink)
   txt(X,y+26*s,nums,8.8*s,'I',muted)
   dx=X+267
   for m in range(9):rect(dx+m*22,y+7*s,19,16*s,green if m<n else '#DCEBE7')
   txt(W-X,y+19*s,f'{n}/9',11.8*s,'B',green,'right')
  y+=40*s
 return y+7*s
svg=re.search(r'<template id="dm-pdf">(.*?)</template>', (HERE/'mock.html').read_text(encoding='utf-8'), re.S).group(1)
doc=fitz.open(stream=svg.encode(),filetype='svg')
im=ImageReader(io.BytesIO(doc[0].get_pixmap(matrix=fitz.Matrix(3,3)).tobytes('png')))
svg2=re.search(r'<template id="pal-pdf">(.*?)</template>',(HERE/'paleta.html').read_text(encoding='utf-8'),re.S).group(1)
d2=fitz.open(stream=svg2.encode(),filetype='svg')
im2=ImageReader(io.BytesIO(d2[0].get_pixmap(matrix=fitz.Matrix(3,3)).tobytes('png')))
def expanel(y):
 xx=X
 rect(xx,y,A,258,paper)
 rect(xx,y,A,35,ink)
 txt(xx+14,y+22,'Exportar ou salvar cópia',13,'B',white)
 txt(xx+A-13,y+22,'Estudo 01    /    Revisão 18',9.4,'I',white,'right')
 txt(xx+14,y+56,'O que você quer fazer?',10,'B',ink)
 txt(xx+267,y+56,'Destino',10,'B',ink)
 for i,(label,fmt) in enumerate([('Imprimir a parte','PDF'),('Ouvir o conjunto','MP3'),('Produzir em pistas','MIDI'),('Abrir em outro editor','MXL'),('Guardar o projeto','.solano')]):
  top=y+66+26*i
  rect(xx+14,top,233,23,white if i else '#D7F0E8')
  c.setStrokeColor(col(green if not i else muted));c.setLineWidth(1)
  c.circle(xx+26,H-top-11.5,4.6,stroke=1,fill=0)
  if not i:
   c.setFillColor(col(green));c.circle(xx+26,H-top-11.5,2.6,stroke=0,fill=1)
  txt(xx+38,top+15,label,9.5,'B' if not i else 'I',ink)
  txt(xx+239,top+15,fmt,9,'B',green,'right')
 rect(xx+267,y+66,A-281,23,white)
 txt(xx+275,y+81,'Baixar neste aparelho',9.7,'I',ink)
 txt(xx+267,y+112,'Parte de clarinete em Si bemol',10.7,'B',ink)
 txt(xx+267,y+130,'Ré maior escrito',10,'I',muted)
 txt(xx+267,y+145,'Dó maior de concerto',10,'I',muted)
 txt(xx+267,y+164,'A4    /    2 páginas',10,'B',green)
 rect(xx+14,y+201,A-28,45,white);rect(xx+14,y+201,3,45,green)
 txt(xx+26,y+218,'Estudo-01_clarinete_r18.pdf',11,'B',green)
 txt(xx+26,y+235,'O PDF usa as quebras da parte. O projeto editável continua na conta.',9.8,'I',ink)

def layout(blocks,s,draw=False):
 y=0
 def addpar(t,width,sz=10,font='I',cl=black,lh=1.4,sp=0,offset=0):
  nonlocal y
  pp=pr(t,width,sz*s,font,cl,lh)
  if draw:put(pp,X+offset,y)
  y+=pp[1]+sp*s
 for b in blocks:
  tp=b[0]
  if tp=='start':y=b[1]
  elif tp=='txt':addpar(b[1],A,10.45,sp=8)
  elif tp=='head':
   y+=3*s;addpar(b[1],A,12.4,'B',ink,1.24,5)
  elif tp=='box':
   y+=3*s
   a,h=pr(b[1],A-29,10.65*s,'B',green,1.25)
   pp=pr(b[2],A-29,10.05*s,'I',ink,1.4)
   hei=h+pp[1]+24*s
   if draw:
    rect(X,y,A,hei,bg);rect(X,y,2.8,hei,green);a.drawOn(c,X+14,H-y-10*s-h);put(pp,X+14,y+14*s+h)
   y+=hei+4*s
  elif tp=='bars':y=bar(y,s,draw)
  elif tp=='export':
   if draw:expanel(y)
   y+=270
  elif tp in ('mock','paleta'):
   h=(332 if tp=='mock' else 340)/680*A
   if draw:c.drawImage(im if tp=='mock' else im2,X,H-y-h,A,h,mask='auto')
   y+=h+11
  elif tp=='tbl':
   _,ratio,rows=b
   ww=[A*w/sum(ratio) for w in ratio];y+=3*s
   for j,r in enumerate(rows):
    pad=6.5*s;pv=(6.8 if j else 6.2)*s
    ps=[pr(cell,w-2*pad,(9.55 if j else 9.0)*s,'I' if k and j else 'B',white if not j else ink if not k else black,1.34) for k,(cell,w) in enumerate(zip(r,ww))]
    h=max(el[1] for el in ps)+2*pv
    if draw:
     rect(X,y,A,h,ink if not j else paper if j%2 else white)
     cum=X
     for w,p in zip(ww,ps):
      put(p,cum+pad,y+pv);cum+=w
     if j:rule(X,y+h,A,line,.46)
    y+=h
   y+=10*s
  elif tp=='cat':
   r=b[1]
   if draw:
    rule(X,y,A)
    txt(X,y+16*s,r['prioridade'],9.6*s,'B',green)
   y+=6*s
   addpar(r['familia'],A-30,11,'B',ink,1.25,3,30)
   addpar(' · '.join(r['candidatos']),A-30,9.75,'I',black,1.34,2,30)
   addpar(r['modelo']+'. '+r['validar'],A-30,9.35,'I',muted,1.32,8,30)
  elif tp=='ref':
   _,code,n,d,url=b
   h=37.5*s
   if draw:
    rule(X,y,A)
    txt(X,y+15*s,code,9.8*s,'B',green)
    txt(X+37,y+15*s,n,9.85*s,'B',ink)
    txt(X+37,y+28*s,d,min(8.85*s,8.85*428/pdfmetrics.stringWidth(d,'I',8.85)),'I',muted)
    txt(W-X,y+20*s,'Abrir',8.6*s,'B',green,'right')
    c.linkURL(url,(X,H-y-h,W-X,H-y),relative=0,thickness=0)
   y+=h
 return y
cover();toc()
group=''
for i,(cat,t,d,raw) in enumerate(pages):
 page=i+3;id='p'+str(page)
 if cat!=group:
  bookmark('g'+id,cat);group=cat
 bookmark(id,t,1);base(page,cat)
 y=69
 pp=pr(t,A,23.7 if len(t)>40 else 25.6,'LB',ink,1.15);put(pp,X,y);y+=pp[1]+10
 pp=pr(d,A,11.65,'I',muted,1.38);put(pp,X,y);y+=pp[1]+15
 bs=[('start',y)]+parse(raw)
 for n in range(110,72,-1):
  s=n/100
  if layout(bs,s)<H-59:break
 yend=layout(bs,s,True)
 if n < 90: print('Revisar fonte pequena na página',page,t)
 assert yend<H-53
 c.showPage()
c.save()
