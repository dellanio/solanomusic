import { useId, useLayoutEffect, useRef, useState } from "react";
import { ChevronDown, FileCheck2 } from "lucide-react";
import type { Artifact, Format, Frozen } from "../../workers/export/frozen";
import { produce } from "./deliver";

type Choice=Format|"parts";
type Props={
  formats:Record<Format,string>;
  many:boolean;
  grouped:boolean;
  toDrive:boolean;
  fingerprint:string;
  blocked:(format:Format,all:boolean)=>string;
  freeze:(format:Format,all:boolean)=>Frozen;
  deliver:(source:Frozen,file:Artifact)=>void;
};

type Ready={source:Frozen;file:Artifact};
const bytes=new Intl.NumberFormat("pt-BR",{maximumFractionDigits:0});

function LocalFile({value,toDrive,blocked,freeze,deliver}:Props & {value:Choice}) {
  const all=value==="parts";
  const format=all?"pdf":value;
  const lock=blocked(format,all);
  const controller=useRef<AbortController|null>(null);
  const [ready,setReady]=useState<Ready>();
  const [stage,setStage]=useState("");
  const [error,setError]=useState("");
  useLayoutEffect(()=>()=>{ controller.current?.abort(); },[]);

  function cancel() {
    controller.current?.abort();
    controller.current=null;
    setStage("");
  }
  async function prepare() {
    if(controller.current || lock) return;
    const task=new AbortController();
    controller.current=task;
    setStage("Preparando");
    setError("");
    try {
      const source=freeze(format,all);
      const file=await produce(source,task.signal,setStage);
      if(!task.signal.aborted) setReady({source,file});
    } catch(error) {
      if(!task.signal.aborted) setError(error instanceof Error && error.name!=="ZodError" ?
        error.message : "Revise as opções do arquivo.");
    } finally {
      if(controller.current===task) {
        controller.current=null;
        setStage("");
      }
    }
  }
  const file=ready?.file;
  return <>
    {lock && <p role="status">{lock}</p>}
    {error && <p role="alert">{error}</p>}
    {stage && <p role="status">{stage} neste aparelho…</p>}
    {ready && file ? <>
      <div role="status" data-file-bytes={file.bytes.byteLength}>
        <strong>{file.name}</strong>
        <p>{bytes.format(file.bytes.byteLength)} bytes · pronto neste aparelho</p>
      </div>
      {file.warnings.length>0 && <details>
        <summary>Avisos deste arquivo ({file.warnings.length})</summary>
        <ul>{file.warnings.map((w,i)=><li key={i}>{w}</li>)}</ul>
      </details>}
      <button type="button" className="primary" disabled={Boolean(lock)}
        onClick={()=>deliver(ready.source,file)}>
        {toDrive?"Enviar cópia conferida ao Drive":"Baixar cópia conferida"}
      </button>
    </> : <button type="button" className="outline" disabled={Boolean(lock) && !stage}
      onClick={stage?cancel:prepare}>{stage?"Cancelar preparo":"Preparar arquivo"}</button>}
  </>;
}

/** A seleção e o painel pertencem ao músico. A cópia temporária só dura
 * até mudar o escopo, o formato, a revisão ou as opções da exportação. */
export function ConferirArquivo(props:Props) {
  const [open,setOpen]=useState(false);
  const [value,setValue]=useState<Choice>("pdf");
  const id=useId();
  return <div className="file-preview">
    <button type="button" className="link-output" aria-expanded={open} aria-controls={id}
      onClick={()=>setOpen(v=>!v)}>
      <FileCheck2 aria-hidden="true" size={18}/>Conferir arquivo e tamanho
      <ChevronDown aria-hidden="true" size={16}/>
    </button>
    <div hidden={!open} id={id}>
      {open && <>
        <label>Formato da conferência
          <select value={value} onChange={e=>setValue(e.target.value as Choice)}>
            {(["pdf","parts","midi","mp3","musicxml","mxl","solano"] as const).map(key=>{
              if(key==="parts" && !props.many) return null;
              const name=key==="parts"?"Partes em ZIP":key==="midi" && props.grouped?"MIDI em ZIP":props.formats[key];
              return <option key={key} value={key}>{name}</option>;
            })}
          </select>
        </label>
        <p>Confira o nome e o tamanho exatos antes de {props.toDrive?"enviar":"baixar"}.
          O preparo usa este aparelho e pode levar alguns instantes.</p>
        {props.toDrive && value==="solano"?
          <p>Para conferir o nome e a pasta do projeto, escolha Salvar .solano no Drive em Continuar editando.</p>:
          <LocalFile key={value+props.fingerprint} value={value} {...props}/>}
      </>}
    </div>
  </div>;
}
