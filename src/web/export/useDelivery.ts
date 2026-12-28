import { useEffect, useRef, useState } from "react";
import type { Artifact, Frozen } from "../../workers/export/frozen";
import type { Account } from "../cloud/session";
import { downloadFile, produce } from "./deliver";
import { exportFromAccount } from "../cloud/exports";

export type Destination = "download" | "drive";
type Task = { frozen:Frozen; destination:Destination; remote:boolean };
type Status = {
  task:Task;
  stage:string;
  busy:boolean;
  error?:string;
  file?:Artifact;
  sending?:boolean;
};
const message=(e:unknown)=>e instanceof Error && e.name!=="ZodError"?e.message:"Não foi possível concluir a exportação.";

/** Resultados ficam somente na memória da sessão. Uma tentativa usa sempre os mesmos bytes. */
export function useDelivery(account:Account|null, notice:(text:string)=>void) {
  const [status,setStatus]=useState<Status|null>(null);
  const controller=useRef<AbortController|null>(null);
  const saving=useRef(false);
  useEffect(()=>()=>{ controller.current?.abort(); },[account]);

  function cancel() {
    if (saving.current) return;
    controller.current?.abort();
    controller.current=null;
    if (status?.busy) notice("Exportação cancelada.");
    setStatus(null);
  }

  async function send(task:Task,file:Artifact,signal:AbortSignal) {
    if (saving.current || signal.aborted) return;
    saving.current=true;
    setStatus({task,file,busy:true,sending:true,stage:"Enviando ao Drive"});
    try {
      if (!account?.drive) throw new Error("O Drive não está configurado nesta conta.");
      await account.drive.connect();
      signal.throwIfAborted();
      await account.drive.saveArtifact(file);
      if (signal.aborted) return;
      setStatus({task,file,busy:false,stage:"Salvo no Drive"});
      notice("Arquivo salvo no Drive · r"+file.revision);
    } catch (e) {
      if (signal.aborted) return;
      setStatus({task,file,busy:false,stage:"Pronto para baixar",error:message(e)});
      notice("Confira o Drive em Exportar. O arquivo continua disponível para baixar.");
    } finally { saving.current=false; }
  }

  async function run(task:Task, prepared?:Artifact) {
    if (saving.current) return;
    controller.current?.abort();
    controller.current=new AbortController();
    const signal=controller.current.signal;
    const update=(stage:string)=>{ if (!signal.aborted) setStatus({task,busy:true,stage}); };
    update("Em fila");
    try {
      await new Promise<void>(resolve=>window.setTimeout(resolve,0));
      signal.throwIfAborted();
      if (task.remote && !account) throw new Error("Entre na conta ou gere o arquivo neste aparelho.");
      if(prepared && (task.remote || prepared.requestId!==task.frozen.requestId ||
          prepared.revision!==task.frozen.revision || prepared.scoreId!==task.frozen.project.score.id))
        throw new Error("A cópia preparada pertence a outro pedido. Confira o arquivo novamente.");
      const file=prepared ?? (task.remote && account
        ? await exportFromAccount(account.api,task.frozen,signal,update)
        : await produce(task.frozen,signal,update));
      signal.throwIfAborted();
      if (task.destination==="drive") {
        if (account?.drive?.connected) return await send(task,file,signal);
        setStatus({task,file,busy:false,stage:"Pronto para enviar"});
        notice("Em Exportar, conecte o Drive ou baixe o arquivo.");
      } else {
        downloadFile(file);
        setStatus({task,file,busy:false,stage:"Pronto"});
        notice(file.warnings.length?"Arquivo pronto. Confira os avisos em Exportar.":"Arquivo pronto · r"+file.revision);
      }
    } catch (error) {
      if (signal.aborted) return;
      const reason=message(error);
      setStatus({task,busy:false,stage:"Falha ao gerar",error:reason});
      notice(reason);
    }
  }
  function again(local = false) {
    if (!status || status.busy || !controller.current) return;
    if (status.file) void send(status.task,status.file,controller.current.signal);
    else {
      const {task}=status;
      // Um pedido sem resultado pode ter sido cancelado no servidor.
      // Um novo processamento conserva a música congelada e ganha outro identificador.
      void run({...task, remote:task.remote && !local,
        frozen:{...task.frozen,requestId:crypto.randomUUID()}});
    }
  }
  return {status,cancel,run,again};
}
export type Delivery=ReturnType<typeof useDelivery>;
