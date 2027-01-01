import { useLayoutEffect, useRef, useState } from "react";
import { maxProjectBytes } from "../core/archive";

export function Studio({close, receive}: {close:()=>void; receive:(file:File)=>void}) {
  const dialog=useRef<HTMLDialogElement>(null);
  const frame=useRef<HTMLIFrameElement>(null);
  const [ready,setReady]=useState(false);
  const [error,setError]=useState("");
  useLayoutEffect(()=>{
    const node=dialog.current!;
    node.showModal();
    return ()=>node.close();
  },[]);
  useLayoutEffect(()=>{
    function message(event:MessageEvent) {
      if(!frame.current?.contentWindow || event.source!==frame.current.contentWindow ||
          (location.protocol==="file:" ? event.origin!=="null" : event.origin!==location.origin)) return;
      if(event.data?.type==="studio.ready") setReady(true);
      if(event.data?.type==="studio.error") setError("Não foi possível converter a grade. Revise as notas ou exporte uma parte.");
      const bytes=event.data?.bytes;
      if(event.data?.type==="studio.score" && bytes instanceof ArrayBuffer &&
          bytes.byteLength>0 && bytes.byteLength<=maxProjectBytes) {
        receive(new File([bytes],"Transcrição.mid"));
      }
    }
    window.addEventListener("message",message);
    return ()=>window.removeEventListener("message",message);
  },[receive]);
  function leave(){
    if(!ready || window.confirm("Fechar o Studio? Use Salvar no Studio para conservar uma cópia com o áudio.")) close();
  }
  return <dialog className="studio-window" aria-label="Studio 2" ref={dialog}
    onCancel={e=>{e.preventDefault();leave();}}>
    <div>
      <button type="button" className="outline" onClick={leave}>Voltar ao editor</button>
      <span role="status">{error || (ready ? "Salve uma cópia para manter o áudio." : "Carregando studio.html…")}</span>
      <button type="button" className="primary" disabled={!ready} onClick={()=>{
        setError("");
        frame.current?.contentWindow?.postMessage({type:"studio.convert"},location.protocol==="file:"?"*":location.origin);
      }}>Revisar no editor</button>
    </div>
    <iframe ref={frame} title="Studio de transcrição MP3" src="./studio.html"/>
  </dialog>;
}
