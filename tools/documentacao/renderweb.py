"""Compile the standalone solanomusic reading edition. Usage: python3 renderweb.py"""
from collections import Counter
from html import escape
from html.parser import HTMLParser
from pathlib import Path
import json
import re
import subprocess
import shutil
from urllib.parse import urlsplit, parse_qs

HERE = Path(__file__).resolve().parent
from plano import OUTPUT, pages_text
OUT = OUTPUT / 'solanomusic-interativo.html'

def read(name):
    return (HERE / name).read_text(encoding="utf-8").strip()

def rows(name, n):
    a = [s.strip().split('|') for s in read(name).splitlines() if s.strip()]
    assert all(len(r)==n for r in a), (name, [r for r in a if len(r)!=n])
    return a

refs, videos, comments = rows('referencias.txt',4), rows('videos.txt',6), rows('comentarios.txt',5)
catalog = json.loads(read('catalogo.json'))
assert [len(refs),len(videos),len(comments),len(catalog)] == [128,16,7,24]
assert len({r[0] for r in refs+videos+comments}) == len(refs+videos+comments)
lookup={r[0]:r for r in videos}
links = {i:(url,name) for i,name,desc,url in refs}
video_url = {}
all_times=set()
all_comments=set()

def seconds(label):
    slots=label.strip().split(':')
    assert len(slots) in {2,3} and all(i.isdigit() for i in slots)
    assert int(slots[-1])<60 and (len(slots)==2 or int(slots[1])<60)
    t=0
    for i in slots:
        t=60*t+int(i)
    return t

def moment(key,stamp):
    return video_url[key]+'&t='+str(seconds(stamp))+'s'

def timings(s):
    return [stamp.strip() for stamp in s.split(',') if ':' in stamp]

for i,vid,date,name,times,desc in videos:
    assert re.fullmatch(r'[a-zA-Z0-9_-]{11}', vid),vid
    video_url[i]='https://www.youtube.com/watch?v='+vid
    ticks=timings(times)
    title=('Musescore Tutorials · Live ' if name.startswith('#') else '')+name
    links[i]=(moment(i,ticks[0]) if ticks else video_url[i],title)
    all_times.update(moment(i,t) for t in ticks)

for i,v,code,question,decision in comments:
    assert re.fullmatch(r'[a-zA-Z0-9_-]+',code)
    link=video_url[v]+'&lc='+code
    links[i]=(link, 'Comentário '+i+' · '+links[v][1])
    all_comments.add(link)

def ext(url,body,title='',cls=''):
    assert urlsplit(url).scheme=='https' and urlsplit(url).netloc and not re.search(r'\s',url),url
    title=' title="'+escape(title)+'"' if title else ''
    cls=' class="'+escape(cls)+'"' if cls else ''
    return f'<a href="{escape(url)}" target="_blank" rel="noopener noreferrer"{title}{cls}>{body}</a>'

def cite(i):
    u,name=links[i]
    return ext(u,'['+escape(i)+']',name,'cite')

def rich(raw):
    content=escape(raw.strip())
    content=content.replace('{Y10~1:07:20}',ext(moment('Y10','1:07:20'),'1:07:20', 'Musescore Tutorials · Live 10','time'))
    content=re.sub(r'\*\*(.+?)\*\*',r'<strong>\1</strong>',content)
    return re.sub(r'\[([A-Z]\d{1,3})\]',lambda m:cite(m[1]) if m[1] in links else m[0],content)

def table(widths,labels,data,kind=''):
    assert len(widths)==len(labels)>0 and all(len(r)==len(widths) for r in data), (widths,labels,data)
    cols=''.join(f'<col style="width:{100*w/sum(widths):.3f}%">' for w in widths)
    header=''.join(f'<th scope="col">{x}</th>' for x in labels)
    out=[f'<div class="tablebox"><table class="{kind}"><colgroup>{cols}</colgroup><thead><tr>{header}</tr></thead><tbody>']
    for row in data:
        out.append('<tr>')
        for j,cell in enumerate(row):
            tag='td' if j else 'th'
            scope='' if j else ' scope="row"'
            out.append(f'<{tag}{scope}><span class="smallhead">{labels[j]}</span><div class="ct">{cell}</div></{tag}>')
        out.append('</tr>')
    out.append('</tbody></table></div>')
    return ''.join(out)

def video_table(part):
    a=[]
    for key,vid,date,name,times,desc in (videos[:9] if part==1 else videos[9:]):
        first=cite(key)+' '+ext(video_url[key],escape(name),links[key][1],'work')+f'<span class="date">{date}</span>'
        timestamps=''.join(ext(moment(key,t),escape(t),links[key][1]+' · '+t,'time') for t in timings(times))
        if not timestamps:
            timestamps=ext(video_url[key],'Início',links[key][1],'time')
        a.append([first,'<div class="times">'+timestamps+'</div>',rich(desc)])
    return table([19,23,58] if part==1 else [34,19,47],['Live' if part==1 else 'Canal e vídeo','Trechos','Observação e aplicação'],a,'videos')

def comment_table():
    a=[]
    for i,key,code,q,d in comments:
        a.append([cite(i)+' '+ext(video_url[key],'Live '+escape(lookup[key][3]),links[key][1],'work'),rich(q),rich(d)])
    return table([17,36,47],['Comentário','Relato ou dúvida','Resposta proposta'],a,'comments')

def catalog_table(page):
    a=[]
    for r in catalog[page*6:(page+1)*6]:
        family=f'<span class="prio {escape(r["prioridade"])}">{escape(r["prioridade"])}</span>'+rich(r['familia'])
        candidates=', '.join(escape(n) for n in r['candidatos'])
        check=f'<span class="model">{rich(r["modelo"])}</span><span class="verify"><strong>Validar</strong> · {rich(r["validar"])}</span>'
        a.append([family,candidates,check])
    return table([24,38,38],['Família','Modelos propostos','Entrada e curadoria'],a,'models')

def ref_list(page):
    out=['<ol class="refs">']
    for i,name,description,url in refs[page*15:(page+1)*15]:
        out.append(f'<li>{cite(i)}<div>'+ext(url,escape(name)+'<span class="external" aria-hidden="true"> ↗</span>',url,'work')+'<span class="what">'+rich(description)+'</span></div></li>')
    out.append('</ol>')
    return ''.join(out)

def bars():
    sets=[('Áudio instável ou ausente',[3,9,10,11,12]),('Falha de abertura ou fechamento inesperado',[2,4,10,11]),('Tablatura (TAB)',[7,9,10]),('Inclusão tardia de anacruse',[3,10])]
    out=['<figure class="incidence"><figcaption>Lives em que o assunto apareceu</figcaption>']
    for name,ids in sets:
        n=len(ids)
        episodes=' '.join(ext(video_url[f'Y{k:02}'],f'#{k:02}',links[f'Y{k:02}'][1]) for k in ids)
        out.append(f'<div class="measure"><div class="topic"><span>{name}</span><strong>{n} de 9</strong></div><div aria-hidden="true" class="track"><i style="width:{100*n/9:.6f}%"></i></div><div class="episodes">Lives {episodes}</div></div>')
    out.append('<p>Uma mesma live pode abordar vários assuntos. A contagem se refere aos vídeos selecionados.</p></figure>')
    return ''.join(out)
def special(s):
    if s=='!videos1':return video_table(1)
    if s=='!videos2':return video_table(2)
    if s=='!comments':return comment_table()
    if s=='!bars':return bars()
    if re.fullmatch('!cat[0-3]',s):return catalog_table(int(s[-1]))
    if re.fullmatch('!ref[0-8]',s):return ref_list(int(s[-1]))
    if s=='!export':return read('export.html')
    if s=='!paleta':return '<div class="mockwrap">'+read('paleta.html')+'</div>'
    if s=='!mock':
        return '<div class="mockwrap">'+read('mock.html')+'<noscript>A demonstração exibe a posição inicial. Ative o JavaScript para mover a nota ou alternar a vista.</noscript></div>'
    raise ValueError('Diretiva inesperada '+s)

text=pages_text.strip()
pages=[]
for line in text.splitlines():
    line=line.strip()
    if not line:continue
    if line.startswith('@'):
        group,title,intro=line[1:].split('|',2)
        pages.append((group,title,intro,[]))
    else:
        pages[-1][3].append(line)
assert pages
directives=[z for g,t,intro,items in pages for z in items if z.startswith('!')]

def body(lines):
    out=[]
    n=0
    while n<len(lines):
        s=lines[n];n+=1
        if s.startswith('|'):
            spec,*headers=s[1:].split('|')
            weights=[float(i) for i in spec.split()]
            data=[]
            while n<len(lines) and lines[n].startswith('|') and not re.match(r'^\|\d+(?: +\d+)+\|',lines[n]):
                data.append([rich(v) for v in lines[n][1:].split('|')]);n+=1
            out.append(table(weights,[rich(x) for x in headers],data))
        elif s.startswith('## '):
            out.append('<h3>'+rich(s[3:])+'</h3>')
        elif s.startswith('^'):
            name,desc=s[1:].split('|',1)
            out.append('<aside class="callout"><h4>'+rich(name)+'</h4><p>'+rich(desc)+'</p></aside>')
        elif s.startswith('!'):out.append(special(s))
        else:out.append('<p>'+rich(s)+'</p>')
    return '\n'.join(out)

def ident(n):return f'capitulo-{n:02}'
def chapter_link(n,label=''):
    return f'<a href="#{ident(n)}">{escape(label or pages[n-1][1])}</a>'

def chapter(n,entry):
    group,title,intro,lines=entry
    prev=chapter_link(n-1,'← Anterior') if n>1 else '<a href="#inicio">↑ Início</a>'
    nxt=chapter_link(n+1,'Próximo →') if n<len(pages) else '<a href="#inicio">↑ Início</a>'
    return f'''<article tabindex="-1" id="{ident(n)}" aria-labelledby="titulo-{n}">
    <div class="chapterid">{n:02} &nbsp;·&nbsp; {escape(group)}</div>
    <h2 id="titulo-{n}">{rich(title)}</h2>
    <p class="intro">{rich(intro)}</p>
    {body(lines)}
    <nav class="pager" aria-label="Navegação do capítulo {n}">{prev}<a href="#indice" class="open-index">Índice</a>{nxt}</nav>
    </article>'''
def index():
    nav=[];last=None
    for n,(group,title,intro,lines) in enumerate(pages,1):
        if group!=last:
            nav.append('<h3>'+escape(group)+'</h3>');last=group
        nav.append(f'<a href="#{ident(n)}"><span>{n:02}</span><span>{escape(title)}</span></a>')
    return ''.join(nav)

def quick():
    links=[chapter_link(1,'Começar a leitura')]
    for k,label in [('!paleta','Mover a paleta'),('!mock','Experimentar a pauta'),('!export','Simular exportação'),('!bars','Dúvidas do YouTube'),('!cat0','Ver instrumentos')]:
        n=next((n for n,p in enumerate(pages,1) if k in p[3]),None)
        if n:links.append(chapter_link(n,label))
    for title,label in [('O que o plano gratuito entrega','Comparar planos'),('Quando a aula começa','Ler depoimentos'),('Como executar as 63 tarefas','Ver tarefas')]:
        links.append(chapter_link(next(k for k,p in enumerate(pages,1) if p[1]==title),label))
    return ''.join(links)

CSS='''
:root{--ink:#123536;--text:#294747;--faint:#4d6665;--green:#00695e;--line:#d9e4e1;--pale:#edf5f3;--header:68px;--w:1220px}
*,*:before,*:after{box-sizing:border-box}
html{font:400 16px/1.62 Inter,-apple-system,BlinkMacSystemFont,"Segoe UI",Arial,sans-serif;color:var(--text);background:white;scroll-padding-top:calc(var(--header) + 15px);text-size-adjust:100%;-webkit-text-size-adjust:100%}
body,p,h1,h2,h3,h4,ol,figure{margin:0}
[hidden]{display:none!important}
a{color:var(--green);text-decoration-thickness:1px;text-underline-offset:3px}
a:hover{text-decoration-thickness:2px}
button,input{font:inherit;color:inherit}
button{cursor:pointer}
a,button,input{-webkit-tap-highlight-color:#d6eee9}
:focus-visible{outline:3px solid #bf5b12;outline-offset:3px}
.skip{position:absolute;z-index:110;left:12px;top:-150px;padding:10px;background:white}
.skip:focus{top:9px}
.mast{position:sticky;top:0;z-index:50;border-bottom:1px solid var(--line);background:#fff}
.mast-inner{max-width:var(--w);height:var(--header);display:flex;align-items:center;gap:12px;margin:auto;padding:0 28px}
.brand{color:var(--ink);font-weight:750;letter-spacing:-.052em;font-size:23px;display:inline-flex;align-items:center;gap:9px;text-decoration:none;line-height:1;flex:none}
.edition{font-size:13px;border-left:1px solid #bed2cc;margin-left:6px;padding-left:18px;color:var(--faint)}
.tools{margin-left:auto;display:flex;align-items:center;gap:9px}
.mastbtn,.roundbtn{display:inline-flex;align-items:center;justify-content:center;gap:9px;font-size:14px;font-weight:600;min-height:44px;min-width:44px;padding:0 14px;text-decoration:none;background:#fff;border:1px solid #c9dbd6;border-radius:8px;color:var(--ink)}
.mastbtn:hover,.roundbtn:hover{background:var(--pale)}
.search-open{background:#f1f6f5;color:var(--green);border-color:transparent}
kbd{font-family:inherit;font-size:12px;font-weight:400;line-height:1.3;border:1px solid #cadcd6;padding:1px 7px;border-radius:4px;background:white}
.mast .open-index{display:none}
.shell{max-width:var(--w);margin:auto;padding:0 28px;display:grid;grid-template-columns:254px minmax(0,1fr);gap:clamp(36px,5.4vw,78px);align-items:start}
#indice{position:sticky;top:calc(var(--header) + 1px);overflow:auto;height:calc(100vh - var(--header) - 1px);height:calc(100dvh - var(--header) - 1px);padding:24px 13px 44px 0;scrollbar-color:#c7dbd5 transparent;scrollbar-width:thin;border-right:1px solid var(--line)}
#indice h2{font-size:18px;letter-spacing:-.03em;line-height:1.5;display:flex;justify-content:space-between;align-items:center;margin:0 10px}
#indice h2 small{font-size:11.5px;letter-spacing:0;font-weight:400;color:var(--faint)}
.toc h3,.chapterid,.overline,.smallhead,.prio{font-size:11.8px;letter-spacing:.09em;text-transform:uppercase;color:var(--green);font-weight:700;line-height:1.45}
.toc h3{margin:24px 9px 7px;font-size:11px}
.toc a{display:grid;grid-template-columns:22px 1fr;gap:6px;padding:8px 9px;text-decoration:none;border-radius:6px;line-height:1.36;font-size:13.4px;color:#355353;align-items:baseline}
.toc a span:first-child{font-size:11px;color:#577574;line-height:1;font-variant-numeric:tabular-nums}
.toc a:hover{background:#f3f7f6}
.toc a[aria-current]{color:#005b50;background:#e6f3ef;font-weight:650}
main{min-width:0;max-width:840px;padding:0 0 25px;overflow-wrap:anywhere}
h1,h2,h3,h4,strong{color:var(--ink)}
.cover{position:relative;padding:clamp(38px,5vw,68px) 0 30px;border-bottom:1px solid var(--line)}
.overline{display:flex;align-items:center;gap:10px;flex-wrap:wrap;letter-spacing:.07em}
.overline time{font-weight:500;color:var(--faint);letter-spacing:0;font-variant-numeric:tabular-nums}
h1{margin:21px 0 18px;font-size:clamp(41px,4.5vw,61px);letter-spacing:-.058em;line-height:1.025;max-width:680px;text-wrap:balance}
h1 span{color:var(--green)}
.cover p{max-width:690px;font-size:clamp(17px,1.5vw,20px);line-height:1.48;color:var(--faint)}
.quick{display:flex;flex-wrap:wrap;gap:7px 15px;margin:22px 0 0;align-items:center}
.quick a{display:flex;align-items:center;min-height:42px;font-size:13.5px;font-weight:650;text-decoration:none}
.quick a:not(:first-child):hover{text-decoration:underline}
.quick a:first-child{color:white;background:var(--green);padding:0 15px;border-radius:7px}
.quick a:first-child:hover{background:var(--ink)}
article{padding:46px 0 23px;border-bottom:1px solid var(--line)}
article:focus{outline:none}
article h2{font-size:clamp(29px,3vw,39px);line-height:1.12;letter-spacing:-.039em;margin:11px 0 17px;text-wrap:balance}
article .intro{font-size:clamp(17px,1.45vw,19px);line-height:1.52;color:#42605d;margin:0 0 25px}
article>p,.callout p{max-width:80ch;margin:0 0 15px}
article>h3{font-size:21px;letter-spacing:-.022em;margin:29px 0 10px;line-height:1.27}
.callout{background:#eef6f3;border-left:3px solid #328c7c;padding:17px 21px 18px;border-radius:0 8px 8px 0;margin:24px 0 0}
.callout h4{font-size:16px;font-weight:700;line-height:1.4;color:#005b50;margin-bottom:6px}
.callout p{font-size:15.5px;margin:0}
.pager{display:flex;justify-content:space-between;align-items:center;margin:23px 0 0;gap:6px}
.pager a{display:inline-flex;min-height:44px;align-items:center;font-size:14px;font-weight:600;text-decoration:none}
.pager a:hover{text-decoration:underline}
.pager .open-index{font-weight:400;color:var(--faint)}
.cite{display:inline-block;color:#006358;font-size:.84em;font-weight:700;line-height:1.5;padding:1px 4px;border-radius:4px;background:#e5f3ee;vertical-align:baseline;white-space:nowrap;text-decoration:none;font-variant-numeric:tabular-nums}
.cite:hover,.time:hover{color:#fff;background:var(--green)}
.tablebox{margin:22px 0;border:1px solid #ccded8;border-radius:9px;overflow:hidden}
table{border-collapse:collapse;width:100%;table-layout:fixed;line-height:1.53;font-size:14.5px}
th,td{text-align:left;vertical-align:top;border-bottom:1px solid var(--line);padding:13px 14px;overflow-wrap:anywhere;font-weight:400}
td{border-left:1px solid #e6ecea}
thead th{font-size:13px;background:#e9f3f0;padding:12px 14px;color:#164940;font-weight:700;line-height:1.4}
tbody th{background:#f8fbfa;color:#183f3a;font-weight:650}
tbody tr:last-child>*{border-bottom:0}
tbody tr:hover td{background:#f9fcfb}
.smallhead{display:none}
.work{text-decoration:none;font-weight:650;line-height:1.38}
.work:hover{text-decoration:underline}
.date{display:block;font-size:12.5px;color:var(--faint);font-weight:400;font-variant-numeric:tabular-nums;margin-top:5px}
.times{display:flex;gap:6px;flex-wrap:wrap}
.time{font-size:13px;background:#f1f6f4;padding:5px 7px;border:1px solid #dce9e4;border-radius:6px;text-decoration:none;font-weight:600;font-variant-numeric:tabular-nums;white-space:nowrap}
.prio{display:table;padding:2px 6px;border-radius:4px;letter-spacing:.02em;font-size:11px;background:#e2f2ed;margin-bottom:5px}
.prio.P1{background:#f4eddd;color:#805818}
.verify,.model,.what{display:block}
.verify,.what{margin-top:4px;color:#486460}
.refs{padding:0;list-style:none;border-top:1px solid var(--line)}
.refs li{border-bottom:1px solid var(--line);padding:13px 3px;display:grid;grid-template-columns:50px minmax(0,1fr);gap:10px;align-items:start;line-height:1.45;font-size:15px}
.refs .cite{text-align:center;margin-top:1px}
.external{font-weight:400;font-family:Arial,sans-serif}
.incidence{padding:22px 24px 18px;border:1px solid var(--line);border-radius:10px}
.incidence figcaption{font-weight:700;color:var(--ink);font-size:17px}
.measure{margin:18px 0}
.topic{display:flex;justify-content:space-between;align-items:baseline;gap:12px;font-size:15px;font-weight:500;line-height:1.3}
.topic strong{white-space:nowrap;font-variant-numeric:tabular-nums}
.track{background:#e6efed;height:12px;border-radius:3px;margin:7px 0 5px;overflow:hidden;position:relative}
.track i{display:block;height:100%;background:#007766}
.track:after{content:"";position:absolute;inset:0;background:linear-gradient(to left,#fff 2px,transparent 2px) 0 0/11.11111% 100%}
.episodes,.incidence p{color:var(--faint);font-size:13px;line-height:1.5}
.episodes a{padding:2px 4px;font-weight:600}
.mockwrap{margin:24px 0;max-width:720px}
.mockwrap noscript{font-size:14px;display:block;margin:9px 0}
.footer{display:flex;justify-content:space-between;align-items:center;gap:14px;font-size:13px;margin:24px 0;color:var(--faint)}
.footer a{white-space:nowrap}
dialog{color:var(--text);border:1px solid var(--line);border-radius:15px;box-shadow:0 24px 100px #122f2a35;background:white;padding:0;width:min(680px,calc(100% - 24px));max-width:none;max-height:85vh;max-height:85dvh;overflow:hidden}
dialog[open]{display:flex;flex-direction:column}
dialog::backdrop{background:#0a292970}
.dialog-heading{display:flex;justify-content:space-between;align-items:center;gap:10px;padding:15px 21px 12px;flex-shrink:0}
.dialog-heading h2{font-size:20px;letter-spacing:-.025em}
.roundbtn{padding:0;font-size:26px;font-weight:400}
#search{display:block;width:calc(100% - 42px);margin:0 21px;height:46px;padding:0 13px;border:1px solid #b7cdc6;border-radius:7px;background:#f7fbf9;font-size:16px;flex-shrink:0}
#count{padding:10px 21px;font-size:13px;line-height:1.35;color:var(--faint)}
#results,#index-list{overflow:auto;overscroll-behavior:contain;min-height:0;padding:0 21px 14px}
#results a{display:block;border-top:1px solid var(--line);padding:13px 0;text-decoration:none;line-height:1.47;font-size:14px;overflow-wrap:anywhere;color:var(--text)}
#results a:hover{background:var(--pale)}
#results b{display:block;color:var(--green);margin-bottom:4px}
mark{background:#fbebaf;color:#352c0a}
#index-list a{min-height:44px;font-size:15px}
#index-list h3{margin-top:13px}
html:has(dialog[open]){overflow:hidden}
@media(max-width:710px){.mockwrap .demo .dm-tools{gap:5px}}
@media(max-width:1050px){
.shell{grid-template-columns:221px minmax(0,1fr);gap:30px}
th,td,thead th{padding:11px}
.toc a{font-size:13px}
}
@media(max-width:920px){
.mast .open-index{display:inline-flex}
.shell{display:flex;flex-direction:column;gap:0;align-items:stretch;max-width:860px}
#indice{height:auto;position:static;order:2;border:0;border-top:1px solid var(--line);padding-right:0;overflow:visible}
#indice .toc a{font-size:15px;min-height:44px}
#indice h2{font-size:21px}
main{width:100%;max-width:none}
.mast-inner{max-width:860px}
}
@media(max-width:710px){
:root{--header:60px}
.mast-inner,.shell{padding-left:18px;padding-right:18px}
.mast-inner{gap:7px}
.edition,kbd{display:none}
.brand{font-size:21px;gap:7px}
.brand svg{width:22px}
.mastbtn{padding:0 10px;gap:6px;font-size:13px}
.quick{gap:4px 14px}
.quick a{min-height:37px;font-size:13px}
.cover{padding:35px 0 24px}
.overline{font-size:11px;column-gap:6px}
h1{font-size:clamp(35px,7vw,43px);margin:16px 0;line-height:1.08}
article{padding:35px 0 18px}
article h2{font-size:29px}
article>h3{font-size:20px}
.callout{padding:16px}
.callout p{font-size:15px}
.incidence{padding:16px 14px}
.topic{font-size:14px}
.tablebox{border:0;overflow:visible;border-radius:0}
table,tbody,tr,th,td{display:block;width:100%;max-width:100%;height:auto;border:0}
colgroup,thead{display:none}
tbody tr{border:1px solid #cfe0da;border-radius:9px;overflow:hidden;margin-bottom:13px}
tbody th,tbody td{padding:12px 14px;border:0;border-bottom:1px solid var(--line);font-size:15.5px}
tbody tr:last-child>*{border-bottom:1px solid var(--line)}
tbody tr>*:last-child{border-bottom:0}
tbody th{background:#eef6f3}
.smallhead{display:block;text-transform:none;font-size:12px;letter-spacing:.01em;color:#3f6761;margin-bottom:5px}
.date{display:inline-block;margin:0 0 0 8px}
.time{padding:7px 10px;font-size:14px}
.prio{display:inline-block;margin:0 8px 0 0}
.refs li{grid-template-columns:44px minmax(0,1fr);font-size:14.5px}
.mockwrap{margin-left:-7px;margin-right:-7px}
}
@media(max-width:470px){
.search-open span{display:none}
.tools{gap:6px}
.footer{font-size:12px}
}
@media(max-width:355px){
.brand{font-size:19px}
.mast-inner,.shell{padding-left:14px;padding-right:14px}
.mastbtn{padding:0 7px}
}
@media print{
:root{--header:0px}
html{font-size:10pt;line-height:1.48;print-color-adjust:exact;-webkit-print-color-adjust:exact}
.mast,.pager,.quick,#indice,dialog,.skip,.footer{display:none!important}
.shell,main{display:block;padding:0;margin:0;max-width:none}
article{break-before:page;padding:0;border:0}
.cover{padding:15mm 0 4mm}
.cover+article{break-before:auto;padding:8mm 0}
h1{font-size:31pt}
article h2{font-size:23pt}
article .intro{font-size:12pt}
.callout,.refs li,tbody tr,.mockwrap,.incidence{break-inside:avoid}
.tablebox{overflow:visible;border:0}
table{display:table;font-size:9pt}thead{display:table-header-group}colgroup{display:table-column-group}tbody{display:table-row-group}tr{display:table-row;border:0}th,td,tbody th,tbody td,thead th{display:table-cell;padding:7px;font-size:9pt;width:auto;max-width:none;border:1px solid var(--line)}
.smallhead{display:none}
}
'''
SCRIPT=r'''
(function(){
  'use strict';
  const one=s=>document.querySelector(s);
  const chapters=Array.from(document.querySelectorAll('main article'));
  const toc=one('#indice .toc');
  const links=Array.from(toc.querySelectorAll('a'));
  const pane=one('#indice');
  const menu=one('#menu');
  const search=one('#find');
  const input=one('#search');
  const results=one('#results');
  const count=one('#count');
  const searchOpen=one('.search-open');
  const dialogReady=typeof search.showModal==='function';
  const normalize=s=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  let active=-1;
  function selectChapter(){
    const bound=one('.mast').getBoundingClientRect().bottom+Math.min(160,innerHeight*.2);
    let index=chapters.findIndex(c=>c.getBoundingClientRect().top>bound);
    index=index<0?chapters.length-1:index-1;
    if(index===active)return;
    active=index;
    links.forEach((a,i)=>{if(i===active)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')});
    if(index>=0&&getComputedStyle(pane).position==='sticky'){
      const rect=links[index].getBoundingClientRect(), viewport=pane.getBoundingClientRect();
      if(rect.top<viewport.top+20||rect.bottom>viewport.bottom-12)pane.scrollTop+=rect.top-viewport.top-viewport.height*.32;
    }
  }
  let pending=false;
  const update=()=>{if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;selectChapter()})};
  addEventListener('scroll',update,{passive:true});
  addEventListener('resize',update);
  selectChapter();
  if(!dialogReady)return;
  [menu,search].forEach(d=>{
    d.querySelector('button').addEventListener('click',()=>d.close());
    d.addEventListener('click',e=>{
      if(e.target===d){
        const r=d.getBoundingClientRect();
        if(e.clientY<r.top||e.clientY>r.bottom||e.clientX<r.left||e.clientX>r.right)d.close();
      }
      if(e.target.closest('a'))d.close();
    });
  });
  document.querySelectorAll('.open-index').forEach(a=>a.addEventListener('click',e=>{
    if(e.ctrlKey||e.metaKey||e.shiftKey||e.altKey)return;
    e.preventDefault();
    const root=one('#index-list');
    root.replaceChildren(toc.cloneNode(true));
    menu.showModal();
    const current=root.querySelector('[aria-current]');
    if(current)current.scrollIntoView({block:'center'});else root.scrollTop=0;
  }));
  const data=chapters.map((ch,i)=>{
    const copy=ch.cloneNode(true);
    copy.querySelectorAll('script,style,template,.pager,.smallhead,noscript').forEach(x=>x.remove());
    const pieces=[];
    const walker=document.createTreeWalker(copy,NodeFilter.SHOW_TEXT);
    while(walker.nextNode())pieces.push(walker.currentNode.textContent.trim());
    const original=pieces.join(' ').replace(/\s+/g,' ').trim();
    return {href:'#'+ch.id,title:links[i].textContent.trim().slice(0,2)+' · '+ch.querySelector('h2').textContent,original,folded:normalize(original)};
  });
  function searchNow(){
    const query=normalize(input.value.trim());
    const terms=query.split(/\s+/).filter(Boolean);
    const matches=terms.length?data.filter(v=>terms.every(t=>v.folded.includes(t))):[];
    const rank=hit=>normalize(hit.title).includes(query)?0:hit.folded.includes(query)?1:2;
    matches.sort((a,b)=>rank(a)-rank(b));
    results.replaceChildren();
    count.textContent=!query?'Procure por instrumento, assunto ou referência.':matches.length===0?'Nenhum capítulo encontrado. Tente outro termo.':matches.length===1?'1 capítulo encontrado':matches.length+' capítulos encontrados';
    const fragment=document.createDocumentFragment();
    for(const hit of matches){
      const link=document.createElement('a');
      link.href=hit.href;
      const name=document.createElement('b');
      name.textContent=hit.title;
      link.append(name);
      const phrase=hit.folded.indexOf(query)>=0?query:terms[0];
      const pos=hit.folded.indexOf(phrase);
      const left=Math.max(0,pos-48),right=Math.min(hit.original.length,pos+phrase.length+87);
      const mark=document.createElement('mark');
      mark.textContent=hit.original.slice(pos,pos+phrase.length);
      link.append((left?'…':'')+hit.original.slice(left,pos),mark,hit.original.slice(pos+phrase.length,right)+(right<hit.original.length?'…':''));
      fragment.append(link);
    }
    results.append(fragment);
    results.scrollTop=0;
  }
  const openFind=()=>{search.showModal();searchNow();input.focus();input.select()};
  input.addEventListener('input',searchNow);
  input.addEventListener('keydown',e=>{
    if(e.key==='Enter'&&results.firstElementChild){e.preventDefault();results.firstElementChild.click()}
    if(e.key==='ArrowDown'&&results.firstElementChild){e.preventDefault();results.firstElementChild.focus()}
  });
  results.addEventListener('keydown',e=>{
    const a=e.target.closest('a');if(!a)return;
    if(e.key==='ArrowUp'){e.preventDefault();(a.previousElementSibling||input).focus()}
    if(e.key==='ArrowDown'){e.preventDefault();(a.nextElementSibling||a).focus()}
  });
  searchOpen.hidden=false;
  searchOpen.addEventListener('click',openFind);
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.isComposing||menu.open||search.open)return;
    if(e.target.matches('input, textarea, select, [contenteditable]'))return;
    if(e.key==='/'){e.preventDefault();openFind()}
  });
})();
'''

def document():
    articles='\n'.join(chapter(i,p) for i,p in enumerate(pages,1))
    return f'''<!doctype html>
<html lang="pt-BR">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="no-referrer">
<meta name="color-scheme" content="light">
<title>solanomusic · Especificação do editor de partituras online</title>
<style>{CSS}</style>
</head>
<body id="inicio">
<a href="#conteudo" class="skip">Ir ao relatório</a>
<header class="mast">
  <div class="mast-inner">
    <a class="brand" href="#inicio" aria-label="solanomusic, voltar ao início"><svg width="25" height="26" viewBox="0 0 23 24" fill="none" aria-hidden="true"><path d="M3 12v5M8.5 7v14M14 3v14M19.5 7v5" stroke="#00695e" stroke-width="3.2" stroke-linecap="round"/></svg>solanomusic</a>
    <span class="edition">Especificação de produto</span>
    <div class="tools">
      <button hidden type="button" class="mastbtn search-open" aria-label="Buscar no relatório" aria-controls="find" aria-haspopup="dialog"><svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><circle cx="10" cy="10" r="7"/><path d="m15 15 6 6"/></svg><span>Buscar</span><kbd aria-hidden="true">/</kbd></button>
      <a href="#indice" class="mastbtn open-index"><svg width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M4 5h16M4 12h16M4 19h16"/></svg>Índice</a>
    </div>
  </div>
</header>
<div class="shell">
<aside id="indice" tabindex="-1"><h2>Índice <small>{len(pages)} capítulos</small></h2><nav class="toc" aria-label="Índice do relatório">{index()}</nav></aside>
<main id="conteudo">
  <header class="cover">
    <div class="overline">Produto e interface · 2.0 <time datetime="2026-12-27">· &nbsp;27/12/2026</time></div>
    <h1>Editor de partituras <span>online</span></h1>
    <p>O SolanoMusic na aula e no ensaio. Compare oito ofertas, experimente a interface e consulte as 63 tarefas de desenvolvimento.</p>
    <nav aria-label="Leituras em destaque" class="quick">{quick()}</nav>
  </header>
  {articles}
  <footer class="footer"><span>solanomusic · 27/12/2026</span><a href="#inicio">Voltar ao início ↑</a></footer>
</main>
</div>
<dialog id="find" aria-labelledby="search-title">
  <div class="dialog-heading"><h2 id="search-title">Buscar no relatório</h2><button type="button" class="roundbtn" aria-label="Fechar busca">×</button></div>
  <input id="search" type="search" placeholder="Ex. clarinete, Drive ou MIDI" aria-label="Termos de busca" autocomplete="off" spellcheck="false" maxlength="128">
  <div id="count" role="status" aria-live="polite"></div><div id="results"></div>
</dialog>
<dialog id="menu" aria-labelledby="menu-title">
  <div class="dialog-heading"><h2 id="menu-title">Índice do relatório</h2><button type="button" class="roundbtn" aria-label="Fechar índice">×</button></div><div id="index-list"></div>
</dialog>
<script>{SCRIPT}</script>
</body></html>'''

class Audit(HTMLParser):
    def __init__(self):
        super().__init__();self.nodes=[];self.href=[];self.sections=0
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if 'id' in a:self.nodes.append(a['id'])
        if tag=='article':self.sections+=1
        if tag=='a':
            assert a.get('href'),a
            self.href.append(a['href'])
        assert 'src' not in a and 'srcset' not in a, (tag,a)

def check(doc):
    a=Audit();a.feed(doc);a.close()
    assert a.sections==len(pages)
    dup=[k for k,n in Counter(a.nodes).items() if n!=1]
    assert not dup,dup
    assert not re.search(r'\*\*[^*<>\n]+\*\*',doc)
    unknown=set(re.findall(r'\[([A-Z]\d{1,3})\]',text))-set(links)
    assert not unknown,('Referências não encontradas',unknown)
    for link in a.href:
        if link.startswith('#'):
            assert link[1:] in a.nodes,link
        else:
            u=urlsplit(link)
            assert u.scheme=='https' and u.netloc and not re.search(r'\s',link)
            if u.netloc=='www.youtube.com':
                q=parse_qs(u.query)
                assert q.get('v',[''])[0] in {v[1] for v in videos},link
                if 't' in q:assert link in all_times,link
                if 'lc' in q:assert link in all_comments,link
    if {'!videos1','!videos2'}.issubset(directives):
        assert all_times.issubset(a.href), all_times-set(a.href)
    if '!comments' in directives:assert all_comments.issubset(a.href)
    if all('!ref'+str(i) in directives for i in range(9)):
        assert set(r[-1] for r in refs).issubset(a.href)
    if all('!cat'+str(i) in directives for i in range(4)):
        assert all(escape(n) in doc for r in catalog for n in r['candidatos'])
    if not shutil.which('node'):
        print('Node.js ausente. Validação de sintaxe JavaScript ignorada.')
    else:
        for script in re.findall(r'<script>(.*?)</script>',doc,flags=re.S):
            subprocess.run(['node','--check'],input=script,text=True,check=True)
    print(f'{a.sections} capítulos · {len(a.href)} links · {len(set(u for u in a.href if u.startswith("https:")))} destinos externos · {len(all_times)} trechos · {len(all_comments)} comentários')
    print('Diretivas presentes:',', '.join(directives))
    print('Catálogo:',sum(len(item['candidatos']) for item in catalog),'modelos')

if __name__=='__main__':
    doc=document()
    check(doc)
    OUT.parent.mkdir(exist_ok=True,parents=True)
    OUT.write_text(doc, encoding='utf-8', newline='\n')
    print(OUT,OUT.stat().st_size,'bytes')
