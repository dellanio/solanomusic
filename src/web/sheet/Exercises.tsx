import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Check, Copy, Download, GripVertical, Image, Play, Plus } from "lucide-react";
import type { Project } from "../../core/archive";
import { copyExercise, exercises, isolateExercise, renameExercise } from "../../core/exercises";
import type { Position } from "../edit";
import { appendExercise, duplicate, reorder } from "../music";
import { exerciseImage, saveImage } from "./png";
import { readSelection } from "./selection";
import { PlayerTransfer, transferOrigins } from "./PlayerTransfer";
import "./exercises.css";

type Props={
  p:Project;
  staffId:string;
  partId:string|undefined;
  change:(operation:(next:Project)=>Position|void)=>void;
  listen:(first:number,last:number)=>void;
};

const reason=(err:unknown)=>err instanceof Error && err.name!=="ZodError" ? err.message :
  "A mudança deixa o trecho incompleto. Confira as ligaduras, repetições e indicações.";

function CopyMeasures({p,insert}:{p:Project;insert:(source:Project,first:number,last:number,title:string,prepared?:Project)=>boolean}) {
  const [source,setSource]=useState<Project>();
  const [first,setFirst]=useState("1"), [last,setLast]=useState("1");
  const [title,setTitle]=useState("");
  const [error,setError]=useState("");
  const [reading,setReading]=useState(false);
  const active=useRef<AbortController|null>(null);
  const fileInput=useRef<HTMLInputElement>(null);
  useEffect(()=>()=>active.current?.abort(),[]);
  const score=source??p;
  const bound=score.score.parts[0]!.measures.length;
  const from=Number(first)-1, to=Number(last)-1;
  const origins=useMemo(()=>transferOrigins(source,from,to),[source,from,to]);

  function add(prepared?:Project) {
    if (!insert(score,from,to,title,prepared)) return;
    setTitle("");
    fileInput.current!.closest("details")!.open=false;
    if (prepared) {
      fileInput.current!.value="";
      void open();
    }
  }

  async function open(file?:File) {
    active.current?.abort();
    setError("");
    setSource(undefined);
    setFirst("1");setLast("1");
    setReading(!!file);
    if (!file) return;
    const controller=active.current=new AbortController();
    try {
      const result=await readSelection(file,controller.signal);
      if (!controller.signal.aborted) setSource(result);
    } catch (err) {
      if (!controller.signal.aborted) setError(reason(err));
    } finally {
      if (!controller.signal.aborted) setReading(false);
    }
  }

  return <details className="copy-measures">
    <summary>Copiar compassos</summary>
    <p>Escolha um intervalo da mesma atividade. Para copiar de outra obra, use a mesma formação.</p>
    <label>Outro projeto .solano
      <input ref={fileInput} type="file" accept=".solano" onChange={e=>void open(e.target.files?.[0])}/>
    </label>
    {error && <p role="alert">{error}</p>}
    <p role="status">{reading?"Lendo a partitura…":source?source.score.title+" · r"+source.score.revision:
      error?"Escolha outro arquivo ou use a própria folha.":"Nesta folha · "+bound+" compassos"}</p>
    {(error||source) && <button type="button" className="outline" onClick={()=>{
      fileInput.current!.value="";void open();
    }}>Usar esta folha</button>}
    <div className="exercise-range">
      <label>Do compasso<input type="number" min={1} max={bound} value={first} onChange={e=>setFirst(e.target.value)}/></label>
      <label>Até o compasso<input type="number" min={1} max={bound} value={last} onChange={e=>setLast(e.target.value)}/></label>
    </div>
    <label>Título da cópia<input maxLength={80} value={title} onChange={e=>setTitle(e.target.value)}/></label>
    {source && origins.length ? <PlayerTransfer key={first+":"+last} p={p} source={source}
      first={from} last={to} title={title} origins={origins} add={add}/> :
      <button type="button" className="primary" disabled={reading||!!error} onClick={()=>add()}>
        Adicionar como exercício
      </button>}
  </details>;
}

export function Exercises({p,staffId,partId,change,listen}:Props) {
  const items=exercises(p);
  const [drag,setDrag]=useState<number>();
  const [destination,setDestination]=useState<number>();
  const [status,setStatus]=useState("");
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const task=useRef<AbortController|null>(null);
  const root=useRef<HTMLElement>(null);
  useEffect(()=>()=>task.current?.abort(),[]);
  function update(fn:Parameters<Props["change"]>[0],message:string,target?:number) {
    try {
      change(fn);
      setStatus(message);
      setError("");
      if (target!==undefined) requestAnimationFrame(()=>{
        const row=root.current?.querySelector<HTMLElement>('[data-exercise="'+target+'"]');
        row?.querySelector<HTMLButtonElement>(".move-handle")?.focus({preventScroll:true});
        row?.scrollIntoView({block:"nearest"});
      });
      return true;
    } catch(err) {setStatus("");setError(reason(err));return false;}
  }
  function move(from:number,to:number) {
    if (from!==to)
      update(d=>reorder(d,from,to),"Exercício "+(from+1)+" movido para a posição "+(to+1)+".",to);
    clearDrag();
  }
  function clearDrag() {setDestination(undefined);setDrag(undefined);}
  async function output(index:number,copy:boolean) {
    task.current?.abort();
    const current=task.current=new AbortController();
    setBusy(true);setStatus("Preparando a imagem…");setError("");
    try {
      const block=isolateExercise(p,index);
      if (copy && (!navigator.clipboard?.write || typeof ClipboardItem==="undefined"))
        throw new Error("Este navegador não copia imagens. Use Baixar imagem.");
      const blob=exerciseImage(block,partId,current.signal);
      if (copy) {
        await navigator.clipboard.write([new ClipboardItem({"image/png":blob})]);
      } else saveImage(await blob,block.score.title);
      if (!current.signal.aborted) setStatus(copy?"Imagem copiada.":"Imagem PNG pronta.");
    } catch(err) {
      if (!current.signal.aborted) {
        setStatus("");
        setError(copy && err instanceof DOMException?"Sem acesso à área de transferência. Use Baixar imagem.":reason(err));
      }
    } finally {if (!current.signal.aborted) setBusy(false);}
  }

  return <section ref={root} className="exercise-list" aria-label="Exercícios da folha">
    <h3>Exercícios da folha</h3>
    <p>Arraste a alça ou use as setas para ordenar. A pausa entre exercícios é de 1 segundo.</p>
    <CopyMeasures p={p} insert={(source,first,last,title,prepared)=>update(d=>{
      if (prepared) Object.assign(d,structuredClone(prepared));
      else copyExercise(d,source===p?d:source,first,last,title);
    },"Cópia independente adicionada.",items.length)}/>
    <div className="exercise-status">
      <span role="status">{drag!==undefined && destination!==undefined ?
        "Mover "+(drag+1)+" para a posição "+(destination+1):status}</span>
      {error && <span role="alert">{error}</span>}
    </div>
    {items.map(({block,first,end},i)=>{
      const n=i+1;
      const target=drag!==undefined && destination===i && drag!==i;
      const field="exercise-"+block.id;
      function commit() {
        const value=document.getElementById(field) as HTMLInputElement;
        if (value.value.trim()===block.title) {value.value=block.title;return;}
        update(d=>renameExercise(d,i,value.value),"Título do exercício "+n+" salvo.");
      }
      return <section key={block.id} aria-label={"Exercício "+n} data-exercise={i}
        data-target={target?"true":undefined}
        onDragOver={e=>{if (drag!==undefined) {e.preventDefault();e.dataTransfer.dropEffect="move";setDestination(i);}}}
        onDrop={e=>{if (drag!==undefined) {e.preventDefault();move(drag,i);}}}>
        <div className="exercise-label">
          <button type="button" className="move-handle" draggable aria-label={"Arrastar exercício "+n}
            title="Arrastar ou usar as setas para mover" onKeyDown={e=>{
              const step=e.key==="ArrowUp"?-1:e.key==="ArrowDown"?1:0;
              if (step && items[i+step]) {e.preventDefault();move(i,i+step);}
            }} onDragStart={e=>{
              e.dataTransfer.effectAllowed="move";
              e.dataTransfer.setData("text/plain",String(n));
              setDrag(i);setDestination(i);
            }} onDragEnd={clearDrag}><GripVertical size={18}/>{n}</button>
          <input key={block.title} id={field} maxLength={80} aria-label={"Título do exercício "+n}
            placeholder="Título opcional" defaultValue={block.title}
            onKeyDown={e=>{if (e.key==="Enter") {e.preventDefault();commit();}}}/>
          <button type="button" aria-label={"Gravar título "+n} title="Gravar título" onClick={commit}><Check size={19}/></button>
        </div>
        <div className="exercise-tools">
          <span>{first+1===end?"Comp. "+end:"Comp. "+(first+1)+"–"+end}</span>
          <button type="button" aria-label="Subir" title="Subir" disabled={i===0} onClick={()=>move(i,i-1)}><ArrowUp size={17}/></button>
          <button type="button" aria-label="Descer" title="Descer" disabled={i===items.length-1} onClick={()=>move(i,i+1)}><ArrowDown size={17}/></button>
          <button type="button" aria-label="Duplicar exercício" title="Duplicar exercício"
            onClick={()=>update(d=>duplicate(d,i),"Exercício duplicado.",i+1)}><Copy size={17}/></button>
          <button type="button" aria-label={"Ouvir exercício "+n} title="Ouvir este exercício"
            onClick={()=>listen(first,end-1)}><Play size={18}/></button>
        </div>
        <details>
          <summary>Opções do exercício {n}</summary>
          {block.origin && <p>Cópia de r{block.origin.revision} · comp. {block.origin.first}–{block.origin.last}</p>}
          <div className="exercise-images">
            <button type="button" className="outline" aria-label={"Copiar trecho "+n} disabled={busy}
              onClick={()=>void output(i,true)}><Image size={17}/>Copiar trecho</button>
            <button type="button" className="outline" aria-label={"Baixar imagem "+n} disabled={busy}
              onClick={()=>void output(i,false)}><Download size={17}/>Baixar imagem</button>
          </div>
        </details>
      </section>;
    })}
    <button type="button" aria-label="Novo exercício" className="outline" onClick={()=>update(d=>({
      voiceId:appendExercise(d,staffId),start:[0,1],ids:[],
    }),"Novo exercício adicionado.",items.length)}><Plus size={18}/>Novo exercício</button>
  </section>;
}
