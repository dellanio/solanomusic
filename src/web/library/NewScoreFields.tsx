import { useState } from "react";
import { searchProfiles } from "../../core/instruments/profile";
import type { Project } from "../../core/archive";
import { tempoUnits } from "../../core/play/tempo";
import {
  formationFrom, majors, minors, modelKey, playersFor, presets, readModels, saveModels,
  type Formation, type Owner,
} from "./newScore";
import "./new-score.css";

const tones:Record<string,string>={C:"Dó",D:"Ré",E:"Mi",F:"Fá",G:"Sol",A:"Lá",B:"Si"};
function pitchLabel(key:string) {
  const name=tones[key[0]!]!+(key.includes("b")?"♭":key.includes("#")?"♯":"");
  return name+(key.endsWith("m")?" menor":" maior");
}
function safeModels(key:string|null) {
  try { return {models:readModels(key),blocked:false}; }
  catch { return {models:[],blocked:true}; }
}

export function NewScoreFields({current,owner}:{current:Project;owner:Owner}) {
  const storeKey=modelKey(owner);
  const [collection,setCollection]=useState(()=>safeModels(storeKey));
  const [notice,setNotice]=useState("");
  const [name,setName]=useState("");
  const [remove,setRemove]=useState<string>();
  const [choice,setChoice]=useState("flute");
  const [search,setSearch]=useState("");
  const [sheet,setSheet]=useState(false);
  const [bars,setBars]=useState("8");
  const [meter,setMeter]=useState("4/4");
  const [key,setKey]=useState("C");
  const [unit,setUnit]=useState("1/4");
  const [bpm,setBpm]=useState("96");
  const [pickup,setPickup]=useState("");
  const {models,blocked}=collection;
  const matches=searchProfiles(search);
  const players=choice?playersFor(choice,models):[];
  const size=players.reduce((n,p)=>n+p.lines.length,0);
  const pulse=tempoUnits.find(u=>u.value.join("/")===unit)!;
  function filter(q:string) {
    setSearch(q);
    const found=searchProfiles(q);
    if (q.trim()) setChoice(found.find(p=>p.id===choice)?.id??found[0]?.id??"");
    else if (!choice) setChoice("flute");
  }
  function commit(next:Formation[],message:string) {
    saveModels(storeKey,next);
    setCollection({models:next,blocked:false});
    setNotice(message);
  }
  function store() {
    try {
      const model=formationFrom(current,name);
      const stored=readModels(storeKey);
      if (stored.some(m=>m.name.localeCompare(model.name,"pt-BR",{sensitivity:"base"})===0)) {
        setNotice("Use outro nome ou remova o modelo anterior.");
        return;
      }
      commit([...stored,model],"Modelo guardado neste navegador.");
      setName("");
      setSearch("");
      setChoice("personal:"+model.id);
    } catch {
      setNotice(!name.trim()?"Dê um nome ao modelo.":"Não foi possível guardar a formação. Confira o espaço deste navegador.");
    }
  }
  function forget(id:string) {
    try {
      const next=readModels(storeKey).filter(m=>m.id!==id);
      commit(next,"Modelo removido. As partituras estão preservadas.");
      if (!next.some(m=>"personal:"+m.id===choice) && choice.startsWith("personal:")) setChoice("flute");
      setRemove(undefined);
    } catch { setNotice("Não foi possível remover o modelo. Tente novamente."); }
  }
  return <section className="new-score" aria-label="Configurar partitura">
    <label>Título<input name="title" autoFocus maxLength={100} placeholder={sheet?"Folha de exercícios":"Sem título"}/></label>
    <div className="new-player">
      <label>Buscar instrumento<input type="search" autoComplete="off" value={search}
        placeholder="Nome, família ou sigla" onChange={e=>filter(e.currentTarget.value)}/></label>
      <label>Instrumento
        <select name="instrument" required value={choice} onChange={e=>setChoice(e.target.value)}>
          {!search.trim() && <optgroup label="Formações">
            {presets.map(([id,title])=><option value={id} key={id}>{title}</option>)}
          </optgroup>}
          {!search.trim() && models.length>0 && <optgroup label="Meus modelos">
            {models.map(m=><option key={m.id} value={"personal:"+m.id}>{m.name}</option>)}
          </optgroup>}
          {matches.length?<optgroup label="Instrumentos e vozes">
            {matches.map(inst=><option value={inst.id} key={inst.id}>{inst.name}</option>)}
          </optgroup>:<option value="">Nenhum resultado</option>}
        </select>
      </label>
    </div>
    {!matches.length && <p role="alert">Tente outra busca. Você também pode criar um perfil pessoal em Instrumentos.</p>}
    <div className="new-count">
      <label>{sheet?"Por exercício":"Compassos"}
        <input name="bars" type="number" value={bars} min={1} max={128} required onChange={e=>setBars(e.target.value)}/>
      </label>
      <label className="flag"><input name="sheet" type="checkbox" checked={sheet} onChange={e=>{
        const on=e.currentTarget.checked;
        setSheet(on);
        setBars(on?"2":"8");
      }}/>Folha de exercícios</label>
    </div>
    <details>
      <summary>Tom, compasso e andamento</summary>
      <div className="form-grid">
        <label className="wide">Tom de concerto
          <select name="key" value={key} onChange={e=>setKey(e.target.value)}>
            {[majors,minors].map((keys,i)=><optgroup key={i} label={i?"Menor":"Maior"}>
              {keys.map(k=><option key={k} value={k}>{pitchLabel(k)} ({k})</option>)}
            </optgroup>)}
          </select>
        </label>
        <label>Fórmula de compasso<input name="meter" value={meter} maxLength={10} required onChange={e=>setMeter(e.target.value)}/></label>
        <label>Grupos de pulsação<input name="groups" maxLength={160} placeholder="Automático"/></label>
        <label>Unidade de andamento
          <select name="tempoUnit" value={unit} onChange={e=>setUnit(e.target.value)}>
            {tempoUnits.map(t=><option key={t.xml+t.value.join("/")} value={t.value.join("/")}>{t.name}</option>)}
          </select>
        </label>
        <label>Batidas por minuto<input name="bpm" type="number" value={bpm} required min={20} max={320} onChange={e=>setBpm(e.target.value)}/></label>
        <label className="wide">Anacruse opcional<input name="pickup" value={pickup} maxLength={10}
          placeholder="Ex. 1/8" onChange={e=>setPickup(e.target.value)}/></label>
      </div>
      <p className="helper">Em 7/8, experimente 2+2+3. A anacruse acrescenta um compasso parcial no início.</p>
    </details>
    <details>
      <summary>Meus modelos</summary>
      {!storeKey ? <p>Para guardar um modelo, use um aparelho de confiança.</p> :
        blocked ? <p role="alert">Os modelos não puderam ser lidos. Nenhum dado foi substituído.</p> : <>
          <p className="helper">Guarde os instrumentos e as vozes da obra que está aberta. As notas e os créditos ficam de fora.</p>
          <label>Nome do modelo<input value={name} maxLength={60} onChange={e=>setName(e.target.value)}/></label>
          <button className="outline" type="button" onClick={store}>Guardar formação atual</button>
          {models.map(m=><div key={m.id} className="model-row">
            <span>{m.name}</span>
            {remove===m.id?<><button type="button" onClick={()=>setRemove(undefined)}>Manter</button>
              <button type="button" onClick={()=>forget(m.id)}>Confirmar remoção</button></> :
              <button type="button" aria-label={"Remover modelo "+m.name} onClick={()=>setRemove(m.id)}>Remover</button>}
          </div>)}
          {notice && <p role="status">{notice}</p>}
        </>}
    </details>
    <div role="status" aria-label="Prévia da partitura" className="new-preview" aria-live="polite">
      <strong>{(sheet?"4 exercícios · ":"")+size+(size===1?" pauta":" pautas")+" · "+bars+
        (bars==="1"?" compasso":" compassos")+(sheet?" por exercício":"")}</strong>
      <span>{pitchLabel(key)+" · "+meter+" · "+pulse.name.toLocaleLowerCase("pt-BR")+" a "+bpm+
        " bpm"+(pickup?" · anacruse "+pickup:"")}</span>
      {players.length>1 && <span>{players.map(item=>item.instrument.name).join(" · ")}</span>}
    </div>
  </section>;
}
