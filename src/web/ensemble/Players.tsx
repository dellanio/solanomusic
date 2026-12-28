import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { ArrowDown, ArrowUp, Keyboard, Volume2 } from "lucide-react";
import type { Project } from "../../core/archive";
import { searchProfiles, soundFallback, validateProfile, type Instrument } from "../../core/instruments/profile";
import { setHit, hitById, previewHit } from "../../core/instruments/kit";
import { chordTabs, positions } from "../../core/instruments/tab";
import { addPart, instrumentFor, locate, uid } from "../music";
import { put, type Position, type Input } from "../edit";
import { displayPitch } from "../../core/pitch";
import { replaceInstrument, tunePart, type KeepPitch } from "./formation";
import { ChangePreview } from "./ChangePreview";
import { loadProfiles, ProfileShelf } from "./ProfileShelf";
import { profileStoreKey, readPersonalProfiles } from "./personalProfiles";
import type { Owner } from "../library/newScore";
import "./controls.css";

type Context = { p: Project; id: string };
type Props = Context & {
  owner?:Owner;
  onMove:(delta:number)=>void;
  onSelect:(partId:string)=>void;
  onOpen:(panel:"midi"|"tuning"|"hit"|"assignments")=>void;
};

const folded=(value:string)=>value.normalize("NFD").replace(/\p{M}/gu,"").toLocaleLowerCase("pt-BR").trim();
function choices(p:Project,query:string,profiles:Instrument[]) {
  const key=folded(query);
  const matches=(item:Instrument)=>[item.name,item.abbr,item.family,item.variant,item.region,...item.aliases??[]]
    .some(value=>value && folded(value).includes(key));
  const embedded=new Map(p.instruments.map(item=>[item.id,item]));
  const options=searchProfiles(query).map(item=>({key:item.id,item:embedded.get(item.id)??item,personal:false}));
  for (const item of p.instruments) {
    if (!options.some(option=>option.key===item.id) && matches(item))
      options.unshift({key:item.id,item,personal:false});
  }
  for (const item of profiles) if (matches(item)) options.push({key:"personal:"+item.id,item,personal:true});
  return options;
}

export function Players(props: Props) {
  return <PlayerEditor key={profileStoreKey(props.owner)??"shared"} {...props}/>;
}

function PlayerEditor({p,id,onOpen,onMove,onSelect,owner}: Props) {
  const [profiles,setProfiles]=useState(()=>loadProfiles(owner));
  const [keep,setKeep]=useState<KeepPitch>("concert");
  const fields=useRef<HTMLDivElement>(null);
  const [draft,setDraft]=useState<Instrument>();
  const [query,setQuery]=useState("");
  const [action,setAction]=useState("replace");
  const current=instrumentFor(p,id);
  const [choice,setChoice]=useState(current.id);
  const options=useMemo(()=>choices(p,query,profiles.items),[p,query,profiles]);
  const option=options.find(candidate=>candidate.key===choice) ?? (choice==="custom" ? undefined : options[0]);
  const chosen=option?.item;
  function readCustom() {
    const form=fields.current?.closest("form");
    if (!form) return;
    try { setDraft(custom(new FormData(form))); }
    catch { setDraft(undefined); }
  }
  useLayoutEffect(()=>{ if (!chosen) readCustom(); },[chosen,query]);
  const destination=chosen??draft;
  const index=p.score.parts.findIndex(part=>part.id===id);
  return <>
    <div className="ensemble-actions">
      <button type="button" className="outline" onClick={()=>onOpen("midi")}><Keyboard size={18}/> Entrada MIDI</button>
      <button type="button" className="outline" onClick={()=>onOpen("assignments")}>Músicos e trocas</button>
      {current.strings && <button type="button" className="outline" onClick={()=>onOpen("tuning")}>Afinação e TAB</button>}
      {current.kit && <button type="button" className="outline" onClick={()=>onOpen("hit")}>Mapa de percussão</button>}
    </div>
    {p.score.parts.length>1 && <div className="ordered-players">
      <label>Parte ativa
        <select value={id} onChange={e=>onSelect(e.target.value)}>
          {p.score.parts.map((part,i)=><option value={part.id} key={part.id}>{i+1}. {instrumentFor(p,part.id).name}</option>)}
        </select>
      </label>
      <button type="button" disabled={!index} aria-label="Subir parte" onClick={()=>onMove(-1)}><ArrowUp size={18}/></button>
      <button type="button" disabled={index===p.score.parts.length-1} aria-label="Descer parte" onClick={()=>onMove(1)}><ArrowDown size={18}/></button>
    </div>}
    <ProfileShelf owner={owner} current={current} profiles={profiles} update={next=>{
      setProfiles(next);setChoice(current.id);setQuery("");setKeep("concert");
    }}/>
    <label>Formação
      <select name="action" value={action} onChange={e=>{setAction(e.target.value);setKeep("concert");}}>
        <option value="replace">Editar instrumento ativo</option>
        <option value="add">Adicionar instrumento à grade</option>
      </select>
    </label>
    <label>Buscar instrumento
      <input name="instrumentQuery" type="search" autoComplete="off" value={query}
        onChange={e=>{
          setQuery(e.target.value);setKeep("concert");
          setChoice(choices(p,e.target.value,profiles.items)[0]?.key??"custom");
        }}
        placeholder="Ex. sax alto ou violão"/>
    </label>
    <label>Instrumento
      <select name="instrument" value={option?.key??"custom"} onChange={e=>{
        setChoice(e.target.value);setKeep("concert");
      }}>
        {options.map(({key,item,personal})=><option key={key} value={key}>
          {item.name}{personal ? " · pessoal" : ""}
        </option>)}
        <option value="custom">Criar instrumento…</option>
      </select>
    </label>
    {chosen ? <p className="helper">{chosen.family && chosen.family+" · "}{soundFallback(chosen)}
      {chosen.low !== undefined && chosen.high !== undefined && <> · Extensão {displayPitch(chosen.low,chosen,"concert")} a {displayPitch(chosen.high,chosen,"concert")}</>}</p> :
      <div className="form-grid" ref={fields} onChange={readCustom}>
        <label className="wide">Nome<input name="custom" maxLength={80} required defaultValue={query}/></label>
        <label>Abreviação<input name="abbr" maxLength={20}/></label>
        <label>Família<input name="family" maxLength={60}/></label>
        <label>Clave<select name="clef">
          <option value="treble">Sol</option><option value="bass">Fá</option><option value="alto">Dó 3</option>
          <option value="tenor">Dó 4</option><option value="percussion">Percussão</option>
        </select></label>
        <label>Linhas<input name="lines" type="number" min={1} max={5} defaultValue={5} required/></label>
        <label>Grave MIDI<input name="low" type="number" min={0} max={127} defaultValue={36} required/></label>
        <label>Agudo MIDI<input name="high" type="number" min={0} max={127} defaultValue={96} required/></label>
        <label className="wide">Semitons acima do som real<input type="number" name="offset" min={-48} max={48} defaultValue={0}/></label>
        <label className="wide">Som<select name="sound"><option value="none">Somente notação</option><option value="synth">Síntese aproximada</option></select></label>
        <label className="flag wide"><input name="grand" type="checkbox"/>Pauta dupla</label>
        <label className="wide">Cordas opcionais em MIDI, da primeira à última
          <input name="strings" placeholder="64, 59, 55, 50, 45, 40" maxLength={110}/>
        </label>
        <label className="wide">Casas para TAB<input name="frets" type="number" min={1} max={48} defaultValue={22}/></label>
      </div>}
    {action==="replace" && chosen?.id!==current.id && <label>Ao trocar
      <select name="keep" value={keep} onChange={e=>setKeep(e.target.value==="written"?"written":"concert")}>
        <option value="concert">Manter a altura real</option>
        <option value="written">Manter a escrita e alterar o som</option>
      </select>
    </label>}
    {action==="replace" && destination && destination.id!==current.id &&
      <ChangePreview key={JSON.stringify([p.score.revision,id,destination.id,keep])}
        p={p} id={id} current={current} next={destination} keep={keep}/>}
    <label>Altura na pauta
      <select name="view" defaultValue={p.layouts.view}>
        <option value="written">Escrita</option><option value="concert">Som real</option>
      </select>
    </label>
  </>;
}

function custom(data: FormData) {
  const get = (key:string) => String(data.get(key)??"").trim();
  const lines = Number(get("lines"));
  if (!Number.isInteger(lines) || lines < 1 || lines > 5) {
    throw new Error("Escolha de 1 a 5 linhas para o novo instrumento.");
  }
  const strings = get("strings") ? get("strings").split(/[,\s]+/).map(Number) : undefined;
  return validateProfile({
    id:uid(),name:get("custom"),abbr:get("abbr")||get("custom").slice(0,6),
    family:get("family")||"Personalizado",clef:get("clef"),version:1,
    percussion:get("clef")==="percussion",grand:data.has("grand"),
    writtenOffset:Number(get("offset")),lines,low:Number(get("low")),high:Number(get("high")),
    sound:get("sound"),...(strings ? {strings,frets:Number(get("frets"))}:{}),
  });
}

export function updatePlayers(p: Project,id:string,data:FormData,owner?:Owner) {
  const key=String(data.get("instrument"));
  const personal=key.startsWith("personal:");
  const item=key==="custom" ? custom(data) : personal ?
    readPersonalProfiles(owner).find(i=>"personal:"+i.id===key) :
    p.instruments.find(i=>i.id===key) ?? searchProfiles("").find(i=>i.id===key);
  if (!item) throw new Error("Escolha um instrumento disponível.");
  const embedded=p.instruments.find(i=>i.id===item.id);
  if (personal && embedded && JSON.stringify(validateProfile(embedded))!==JSON.stringify(item))
    throw new Error("Este perfil tem uma versão diferente na obra. Salve uma nova cópia pessoal.");
  const part = data.get("action")==="add" ? addPart(p,item) :
    replaceInstrument(p,id,item,data.get("keep")==="written"?"written":"concert",data.get("confirmChange")==="on");
  p.layouts.view = data.get("view")==="concert" ? "concert" : "written";
  return part;
}

export function Tuning({p,id,pos}:{p:Project;id:string;pos:Position}) {
  const inst=instrumentFor(p,id);
  const {e}=locate(p,pos.voiceId,pos.start);
  return <>
    <p>{inst.name} · A primeira corda fica no alto da TAB. Os números indicam alturas MIDI reais.</p>
    {e.kind==="note" && <>
      <p className="helper">A casa zero é a corda solta com o capotraste atual. Para manter a altura
        e permitir a troca de corda, escolha Automática.</p>
      {chordTabs(inst,e,true).includes(null) && <p role="alert">
        Há alturas sem posição na TAB. Confira as cordas do acorde e a afinação.
      </p>}
    </>}
    {e.kind==="note" && [e.midi,...(e.extra??[])].map((pitch,index)=>{
      const current=index===0 ? e.tab : e.extraTabs?.[index-1];
      return <label key={index}>Posição de {displayPitch(pitch,inst,"concert")}
        <select name={"pos-"+index} defaultValue={current?.string??0}>
          <option value={0}>Automática</option>
          {positions(inst,pitch).map(t=><option key={t.string} value={t.string}>Corda {t.string} · casa {t.fret}</option>)}
        </select>
      </label>;
    })}
    <div className="form-grid">
      {inst.strings?.map((n,i)=><label key={i}>Corda {i+1} · {displayPitch(n,inst,"concert")}
        <input type="number" name={"tuning-"+(i+1)} min={0} max={127} defaultValue={n} required/>
      </label>)}
    </div>
    <label>Capotraste<input type="number" name="capo" min={0} max={inst.frets??0} defaultValue={inst.capo??0} required/></label>
    <label>Ao afinar<select name="retune">
      <option value="pitch">Manter altura e ajustar a casa</option>
      <option value="position">Manter posição e alterar o som</option>
    </select></label>
  </>;
}

export function updateTuning(p: Project, pos: Position, id: string, data: FormData) {
  const { e } = locate(p, pos.voiceId, pos.start);
  const inst = instrumentFor(p, id);
  if (!inst.strings) throw new Error("Este instrumento não tem TAB.");
  const choice = e.kind === "note" ? {
    id: e.id,
    tabs: [e.midi, ...(e.extra ?? [])].map((pitch, index) => {
      const value = data.get("pos-" + index);
      if (value === null) return index ? e.extraTabs?.[index - 1] ?? null : e.tab ?? null;
      if (value === "0") return null;
      const position = positions(inst, pitch).find(tab => tab.string === Number(value));
      if (!position) throw new Error("Confira a corda escolhida para " + displayPitch(pitch, inst, "concert") + ".");
      return position;
    }),
  } : undefined;
  const strings = inst.strings.map((_, i) => {
    const value = data.get("tuning-" + (i + 1));
    if (!value || !Number.isInteger(Number(value)) || Number(value) < 0 || Number(value) > 127) {
      throw new Error("Confira a altura da corda " + (i + 1) + ".");
    }
    return Number(value);
  });
  const mode = data.get("retune") === "position" ? "position" : "pitch";
  tunePart(p, id, strings, Number(data.get("capo")), mode, choice);
}

export function HitPicker({inst,onSound}:{inst:Instrument;onSound:(pitch:number)=>void}) {
  const [id,setId]=useState(inst.kit![0]!.id);
  const hit=hitById(inst,id);
  return <>
    <p>{inst.name} · Escolha a técnica. A pré-escuta preserva a partitura.</p>
    <label>Golpe<select name="hit" value={id} onChange={e=>setId(e.target.value)}>
      {inst.kit!.map(h=><option key={h.id} value={h.id}>{h.name} · linha {h.line}</option>)}
    </select></label>
    <p>Linha {hit.line} · cabeça {hit.head} · entrada {hit.input??hit.midi} · som {hit.midi}</p>
    <button type="button" className="outline" onClick={()=>previewHit(inst,id,onSound)}><Volume2 size={17}/> Pré-escutar golpe</button>
  </>;
}

export function putHit(p:Project,id:string,pos:Position,input:Input,hitId:string) {
  const inst=instrumentFor(p,id);
  const hit=hitById(inst,hitId);
  const {m}=locate(p,pos.voiceId,pos.start);
  const voiceId=hit.voice ? m.voices[hit.voice-1]?.id ?? pos.voiceId : pos.voiceId;
  const next=put(p,{...pos,voiceId},{...input,rest:false},hit.midi);
  const note=locate(p,voiceId,next.start).e;
  if (note.kind==="note") setHit(inst,note,hit.id);
  return next;
}
