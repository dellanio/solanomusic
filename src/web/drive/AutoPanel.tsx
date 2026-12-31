import {useSyncExternalStore} from "react";
import type {Account} from "../cloud/session";
import type {AutoDrive} from "./autosave";

const none = () => () => {};
const zero = () => 0;
export function useAuto(account: Account | null){
  const auto=account?.auto;
  useSyncExternalStore(auto?.subscribe??none,auto?.snapshot??zero);
  return auto;
}

const labels = {
  idle:"Aguardando uma revisão da conta", off:"Desativado", pending:"Sincronização pendente",
  saving:"Salvando no Drive…", saved:"Salvo no Google Drive", error:"Erro ao salvar",
  conflict:"Conflito encontrado", connect:"Reconectar Google Drive", offline:"Trabalhando offline",
};
export function driveLabel(auto:AutoDrive,id:string,pending:boolean){
  const state=auto.status(id);
  return pending && state.phase!=="offline" && state.phase!=="conflict"
    ? "Sincronização pendente" : labels[state.phase];
}
export function AutoPanel({account,id,busy}:{account:Account;id:string;busy:boolean}){
  const auto=useAuto(account);
  const drive=account.drive;
  if(!auto || !drive || (!drive.connected && !auto.enabled)) return null;
  const state=auto.status(id);
  const revision=account.sync.confirmedRevision(id);
  const shared=!account.trusted;
  const send=()=>{
    if(revision) auto.enqueue(id,revision);
    void auto.flush();
  };
  return <section className="drive-auto" aria-label="Sincronização automática">
    <label>
      <input type="checkbox" checked={auto.enabled} disabled={busy}
        onChange={e=>{
          if(e.currentTarget.checked){auto.enable();send();}
          else auto.disable();
        }} />
      Salvar automaticamente no Drive
    </label>
    <small>Partitura atual e próximas edições em <bdi>{(auto.enabled?auto.folder:drive.folder)?.name??"SolanoMusic"}</bdi>.
      {" "}O histórico continua na conta. {shared?"Neste aparelho, a fila dura só até sair ou fechar a página.":""}</small>
    {auto.enabled && <>
      <strong role="status">{driveLabel(auto,id,account.sync.snapshot().pending)}</strong>
      {state.time && <small>Última confirmação · r{state.revision} · {new Date(state.time).toLocaleString("pt-BR")}</small>}
      {auto.pending>0 && <small>Na fila deste aparelho · {auto.pending}</small>}
      {state.phase==="conflict" && <small>Confira a versão na conta e no Drive. Uma nova cópia preserva o arquivo anterior.</small>}
      {state.phase==="error" && <small role="alert">{state.detail}</small>}
      {drive.connected && <div>
        {state.phase==="conflict" ?
          <button type="button" className="outline" disabled={busy||!revision}
            onClick={()=>{auto.newCopy(id);send();}}>Salvar nova cópia automática</button> :
          <button type="button" className="outline" disabled={busy||state.phase==="saving"||(!revision&&!auto.pending)}
            onClick={send}>Sincronizar agora</button>}
        {drive.folder?.id!==auto.folder?.id && <button type="button" className="outline" disabled={busy}
          onClick={()=>auto.enable()}>Usar este destino para o salvamento automático</button>}
      </div>}
    </>}
    {auto.warning && !auto.enabled && <small role="alert">{auto.warning}</small>}
  </section>;
}
