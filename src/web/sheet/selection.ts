import type { Project } from "../../core/archive";
import type { Request, Reply } from "../import/reader.worker";
import Reader from "../import/reader.worker?worker&inline";

// Ler sem abrir a obra na biblioteca, sem trocar seu identificador de origem
// e sem associar a aquisição a qualquer conta ou sessão.
export function readSelection(file:File, signal:AbortSignal):Promise<Project> {
  return new Promise((resolve,reject)=>{
    signal.throwIfAborted();
    if (file.size>8*1024*1024 || !/\.solano$/i.test(file.name))
      throw new Error("Escolha um projeto .solano de até 8 MiB.");
    const reader=new Reader();
    function end() {
      clearTimeout(timer);
      signal.removeEventListener("abort",cancel);
      reader.terminate();
    }
    function fail(reason:string) {end();reject(new Error(reason));}
    function cancel() {end();reject(signal.reason);}
    const timer=window.setTimeout(()=>fail("A leitura excedeu dez segundos. Tente uma obra menor."),10000);
    signal.addEventListener("abort",cancel,{once:true});
    reader.onerror=event=>{event.preventDefault();fail("Erro na leitura do projeto de origem.");};
    reader.onmessageerror=()=>fail("Erro de comunicação ao ler o projeto.");
    reader.onmessage=({data}:MessageEvent<Reply>)=>{
      if (data.kind!=="native") {
        fail(data.kind==="error"?data.message:"Escolha um projeto .solano.");
        return;
      }
      end();
      resolve(data.project);
    };
    try {reader.postMessage({file,grid:16,purpose:"selection"} satisfies Request);}
    catch {fail("Não foi possível enviar a obra ao leitor.");}
  });
}
