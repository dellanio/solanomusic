import { useState } from "react";
import type { Instrument } from "../../core/instruments/profile";
import type { Owner } from "../library/newScore";
import { profileStoreKey, readPersonalProfiles, removePersonalProfile, savePersonalProfile } from "./personalProfiles";

export type ProfileList={items:Instrument[]; error?:string};
const reason=(e:unknown)=>e instanceof Error && e.name!=="ZodError" ? e.message : "Confira os dados do perfil.";

export function loadProfiles(owner?:Owner):ProfileList {
  try { return {items:readPersonalProfiles(owner)}; }
  catch (e) { return {items:[],error:reason(e)}; }
}

type Props={
  owner:Owner|undefined; current:Instrument; profiles:ProfileList;
  update:(profiles:ProfileList)=>void;
};
export function ProfileShelf({owner,current,profiles,update}:Props) {
  const [name,setName]=useState("");
  const [selected,setSelected]=useState("");
  const [confirm,setConfirm]=useState(false);
  const [message,setMessage]=useState("");
  const [issue,setIssue]=useState("");
  const item=profiles.items.find(profile=>profile.id===selected)??profiles.items[0];
  function clear() {
    setMessage("");
    setIssue("");
    setConfirm(false);
  }
  function save() {
    clear();
    try {
      const stored=savePersonalProfile(owner,current,name);
      update(loadProfiles(owner));
      setSelected(stored.id);
      setName("");
      setMessage("Perfil salvo neste aparelho. Procure pelo nome para usá-lo em outra parte.");
    } catch (e) { setIssue(reason(e)); }
  }
  function remove() {
    clear();
    if (!item || !confirm) return;
    try {
      removePersonalProfile(owner,item.id);
      update(loadProfiles(owner));
      setSelected("");
      setMessage("Perfil removido deste aparelho. A obra mantém sua própria cópia.");
    } catch (e) { setIssue(reason(e)); }
  }
  return <details>
    <summary>Perfis pessoais</summary>
    {!profileStoreKey(owner) ? <p>Use um aparelho de confiança para guardar perfis pessoais.
      {owner && !owner.trusted && " Ao sair do aparelho compartilhado, serão removidos os perfis e modelos desta conta salvos anteriormente neste navegador."}</p> :
      profiles.error ? <p role="alert">{profiles.error}</p> : <>
      <p className="helper">Salve uma cópia de {current.name}, com a afinação e o mapa atuais.
        {owner ? " A cópia fica neste navegador para esta conta, mesmo após sair." :
          " Quem usar a edição local neste navegador poderá ver os perfis."}
        {" "}Limpar os dados do site apaga o cadastro.</p>
      <label>Nome do perfil<input maxLength={80} autoComplete="off" value={name}
        onChange={e=>{clear();setName(e.target.value);}}
        onKeyDown={e=>{
          if (e.key!=="Enter" || e.nativeEvent.isComposing) return;
          e.preventDefault();
          if (!e.repeat) save();
        }}/></label>
      <button type="button" className="outline" onClick={save}>Salvar perfil atual</button>
      {item && <>
        <label>Perfis salvos<select value={item.id} onChange={e=>{clear();setSelected(e.target.value);}}>
          {profiles.items.map(profile=><option key={profile.id} value={profile.id}>{profile.name}</option>)}
        </select></label>
        {confirm ? <>
          <p>Remover a cópia de {item.name} deste aparelho? Os arquivos já salvos continuarão com o perfil.</p>
          <div className="ensemble-actions">
            <button type="button" className="outline" onClick={clear}>Manter perfil</button>
            <button type="button" className="outline" onClick={remove}>Confirmar remoção do perfil</button>
          </div>
        </> : <button type="button" className="outline" onClick={()=>{clear();setConfirm(true);}}>Remover perfil pessoal</button>}
      </>}
      {issue && <p role="alert">{issue}</p>}
      {message && <p role="status">{message}</p>}
    </>}
  </details>;
}
