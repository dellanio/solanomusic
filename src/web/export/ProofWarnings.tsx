import { useEffect, useRef, useState } from "react";
import type { Project } from "../../core/archive";
import { measureNumber } from "../../core/measures";
import type { SystemRow } from "../../layout/part";
import { checkProof, type ProofIssue } from "./checkProof";

type Report={pages:SystemRow[][]; issues:ProofIssue[]};
type Options={
  project:Project; pages:SystemRow[][]; partId:string|undefined; isolated:boolean; visible:boolean;
};

/** A medição espera as fontes e a montagem das pautas. A vista anterior nunca bloqueia a seguinte. */
export function useProofWarnings({project,pages,partId,isolated,visible}:Options) {
  const ref=useRef<HTMLDivElement>(null);
  const [report,setReport]=useState<Report|null>(null);
  const [failure,setFailure]=useState<SystemRow[][]|null>(null);
  useEffect(()=>{
    if(!visible) {setReport(null);setFailure(null);return;}
    let frame=0;
    let live=true;
    const refresh=()=>{
      if(!live) return;
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>{
        if(!live || !ref.current) return;
        try {
          setReport({pages,issues:checkProof(ref.current,project,pages,partId,isolated)});
          setFailure(null);
        } catch {setFailure(pages);}
      });
    };
    // Ao retornar, o diálogo ainda pode estar fechado no primeiro desenho.
    // A pauta ganha largura depois de showModal. Inspecione cada novo SVG.
    const observer=new MutationObserver(refresh);
    ref.current?.querySelectorAll(".staff").forEach(s=>observer.observe(s,{childList:true}));
    void document.fonts.ready.then(refresh);
    return ()=>{live=false;observer.disconnect();cancelAnimationFrame(frame);};
  },[pages,project,partId,isolated,visible]);
  const issues=visible && report?.pages===pages ? report.issues : null;
  return {ref,issues,failed:visible&&failure===pages,blocked:issues?.some(v=>v.blocking)??false};
}

type NoticeProps={
  full:Project; offset:number; issues:ProofIssue[]|null; failed:boolean; reveal:(issue:ProofIssue)=>void;
};

export function ProofWarnings({full,offset,issues,failed,reveal}:NoticeProps) {
  const [accepted,setAccepted]=useState(false);
  const [count,setCount]=useState(6);
  if(failed) return <p role="alert">Não foi possível conferir a prévia. Reabra a prova para tentar novamente.</p>;
  if(!issues) return <p role="status">Conferindo a prova…</p>;
  if(!issues.length) return <p role="status">Nenhum alerta na prova.</p>;
  const blockers=issues.filter(x=>x.blocking).length;
  const title=issues.length+(issues.length===1?" alerta":" alertas");
  return <div className="proof-warnings" data-blocked={Boolean(blockers)}>
    <div role="status"><strong>{title}</strong>
      {blockers>0?" · Corrija os itens obrigatórios antes de gerar o PDF.":accepted?
        " · Avisos aceitos para esta vista.":" · Revise antes de imprimir."}</div>
    {!accepted && <>
      <ol>{issues.slice(0,count).map((issue,i)=>{
        const number=measureNumber(full.score.parts[0]!.measures,offset+issue.index);
        return <li key={i}>
          <button type="button" onClick={()=>reveal(issue)}>
            <strong>{issue.message}</strong>
            <span>{issue.instrument} · compasso {number} · pág. {issue.page}</span>
            <span>{issue.blocking?"Correção obrigatória · ":""}Ir para {issue.title==="heading" ? "o cabeçalho" :
              issue.title==="exercise" ? "o título do exercício" : issue.title==="score" ? "o título da partitura" : "a pauta"}</span>
          </button>
        </li>;
      })}</ol>
      {count<issues.length && <button type="button" onClick={()=>setCount(n=>n+12)}>Mostrar mais alertas</button>}
    </>}
    {!blockers && <button type="button" onClick={()=>setAccepted(!accepted)}>
      {accepted?"Rever avisos":"Aceitar avisos desta vista"}</button>}
  </div>;
}
