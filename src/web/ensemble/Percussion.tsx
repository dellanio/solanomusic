import { useEffect, useMemo, useRef, useState } from "react";
import { probeHit } from "../audio/probe";
import { Volume2 } from "lucide-react";
import type { Project } from "../../core/archive";
import { hitById, previewHit, setHit } from "../../core/instruments/kit";
import { type KitEdit, previewKit, saveKit } from "../../core/instruments/percussion";
import type { Instrument, KitHit } from "../../core/instruments/profile";
import { partFor } from "../../core/model";
import { ensureVoice } from "../../core/voices";
import { measureNumber } from "../../core/measures";
import { compare } from "../../core/time";
import { put, type Input, type Position } from "../edit";
import { instrumentFor, locate, staffOf } from "../music";

type Props = { p: Project; pos: Position; partId: string; volume:number; pause:()=>void };
type Action = KitEdit["action"] | "insert";
type Fields = {
  hitName: string; hitLine: string; hitHead: string; hitInput: string;
  hitMidi: string; hitVoice: string; hitStem: string;
};
const heads: Record<KitHit["head"], string> = {
  normal: "Normal", X: "Cruz", CX: "Cruz em círculo", DI: "Losango", SQ: "Quadrada",
  TU: "Triângulo para cima", TD: "Triângulo para baixo", CI: "Círculo",
};

function fields(hit: KitHit): Fields {
  return {
    hitName: hit.name, hitLine: String(hit.line), hitHead: hit.head, hitMidi: String(hit.midi),
    hitInput: String(hit.input ?? ""), hitVoice: String(hit.voice ?? ""), hitStem: hit.stem ?? "",
  };
}

function newFields(inst: Instrument): Fields {
  const list = inst.kit ?? [];
  const keys = Array.from({ length:128 }, (_,i)=>(i+36)%128);
  const input = keys.find(key=>!list.some(hit=>(hit.input ?? hit.midi)===key));
  for (let line = 1; line <= (inst.lines ?? 5); line++) {
    const row = list.filter(hit=>hit.line===line);
    const head = Object.keys(heads).find(shape=>!row.some(hit=>hit.head===shape));
    if (!head) continue;
    const midi = keys.find(key=>!row.some(hit=>hit.midi===key)) ?? 36;
    return {
      hitName:"", hitLine:String(line), hitHead:head, hitMidi:String(midi),
      hitInput:String(input ?? midi), hitVoice:"1", hitStem:"up",
    };
  }
  return { hitName:"", hitLine:"1", hitHead:"normal", hitMidi:"36", hitInput:"", hitVoice:"", hitStem:"" };
}

function integer(value: string, field: string) {
  if (!/^\d+$/.test(value)) throw new Error("Confira " + field + ".");
  return Number(value);
}

function edit(action: string, id: string, draft: Fields): KitEdit {
  if (action === "remove") return { action, id };
  if (action !== "edit" && action !== "add") throw new Error("Escolha uma operação do mapa.");
  const { hitName, hitHead, hitLine, hitInput, hitMidi, hitVoice, hitStem } = draft;
  if (!hitName.trim()) throw new Error("Dê um nome à técnica.");
  if (!Object.hasOwn(heads, hitHead)) throw new Error("Confira a cabeça do golpe.");
  if (hitStem && hitStem !== "up" && hitStem !== "down") throw new Error("Confira a direção da haste.");
  const hit: KitHit = {
    id, name:hitName.trim(), line:integer(hitLine,"a linha da pauta"),
    head:hitHead as KitHit["head"], midi:integer(hitMidi,"a chave de som"),
  };
  if (hitStem === "up" || hitStem === "down") hit.stem = hitStem;
  if (hitVoice) hit.voice = integer(hitVoice,"a voz de entrada");
  if (hitInput) hit.input = integer(hitInput,"a tecla de entrada");
  return { action, hit };
}

/** A técnica pode encaminhar o golpe a uma voz diferente da selecionada.
 * Refazer a consulta ao confirmar impede usar uma autorização antiga. */
function replacement(p:Project, pos:Position, inst:Instrument, hit:KitHit) {
  const {m}=locate(p,pos.voiceId,pos.start);
  const target=hit.voice ? m.voices[hit.voice-1] : m.voices.find(voice=>voice.id===pos.voiceId);
  if (!target) return;
  const {e}=locate(p,target.id,pos.start);
  if (e.kind!=="note") return;
  const bars=staffOf(p,pos.voiceId).measures;
  const where="Compasso "+measureNumber(bars,bars.indexOf(m))+" · voz "+(m.voices.indexOf(target)+1);
  const name=inst.kit?.find(item=>item.id===e.hit)?.name ?? "nota MIDI "+e.midi;
  if (compare(e.start,pos.start)!==0) return {error:where+". Selecione o início do golpe ou escolha uma pausa."};
  return {
    where, label:"Substituir "+name+" por "+hit.name+" e manter a duração",
    value:JSON.stringify([p.score.revision,target.id,e.id,e.hit,e.midi,hit.id]),
  };
}

export function submitPercussion(p: Project, partId: string, pos: Position, input: Input, data: FormData): Position {
  const field = (name: string) => String(data.get(name) ?? "").trim();
  const action = field("hitAction") || "insert";
  const id = field("hit");
  const staff = staffOf(p, pos.voiceId);
  if (partFor(p.score, staff.id).id !== partId) throw new Error("Confira a parte ativa.");
  if (action === "insert") {
    const inst=instrumentFor(p,partId);
    const hit=hitById(inst,id);
    const occupied=replacement(p,pos,inst,hit);
    if (occupied?.error) throw new Error(occupied.error);
    if (occupied && data.get("replaceHit")!==occupied.value)
      throw new Error(occupied.where+". Confirme a substituição ou escolha uma pausa.");
    if (hit.voice) ensureVoice(p,staff.id,hit.voice);
    const {m}=locate(p,pos.voiceId,pos.start);
    const voiceId=hit.voice ? m.voices[hit.voice-1]!.id : pos.voiceId;
    const next=put(p,{...pos,voiceId},{...input,rest:false},hit.midi);
    const note=locate(p,voiceId,next.start).e;
    if (note.kind==="note") setHit(inst,note,id);
    return next;
  }
  if (action === "remove" && !data.has("confirmRemove")) throw new Error("Confirme a retirada da técnica.");
  const change = edit(action, id, {
    hitName:field("hitName"), hitLine:field("hitLine"), hitHead:field("hitHead"), hitMidi:field("hitMidi"),
    hitInput:field("hitInput"), hitVoice:field("hitVoice"), hitStem:field("hitStem"),
  });
  saveKit(p, partId, change, data.has("applyLinked"));
  return pos;
}

function description(hit: KitHit) {
  const stem = hit.stem === "up" ? "para cima" : hit.stem === "down" ? "para baixo" : "automática";
  return "Linha " + hit.line + " · " + heads[hit.head] + " · voz " + (hit.voice ?? "ativa") +
    " · haste " + stem + " · entrada " + (hit.input ?? hit.midi) + " · som " + hit.midi;
}

function Legend({ inst, onSound }: { inst: Instrument; onSound: (midi:number)=>void }) {
  if (!inst.kit) return null;
  return <section data-kit-legend="" aria-label="Legenda do mapa salvo" style={{ minWidth:0 }}>
    <h3 style={{ margin:"0 0 6px", fontSize:18 }}>Legenda do mapa salvo</h3>
    <p>A linha 1 é a inferior. Cada botão toca somente o som de referência.</p>
    <ul style={{ padding:0, margin:0, listStyle:"none" }}>
      {inst.kit.map(hit=><li key={hit.id} data-hit-id={hit.id}
        style={{ display:"grid", gridTemplateColumns:"1fr auto", alignItems:"center", gap:10,
          paddingBlock:12, borderBottom:"1px solid #d3e2df" }}>
        <div style={{ minWidth:0, overflowWrap:"anywhere" }}>
          <b>{hit.name}</b>
          <p style={{ fontSize:14 }}>{description(hit)}</p>
        </div>
        <button type="button" aria-label={"Ouvir " + hit.name} className="outline"
          onClick={()=>previewHit(inst,hit.id,onSound)}><Volume2 size={18}/></button>
      </li>)}
    </ul>
  </section>;
}

const row = { display:"grid", gridTemplateColumns:"repeat(2, minmax(0, 1fr))", gap:12 };
const fieldStyle = { minWidth:0, maxWidth:"100%", paddingInline:8 };
const checkStyle = { width:22, height:22, minHeight:22, flexShrink:0, padding:0, margin:0 };
const checkLabel = { display:"flex", alignItems:"center", gap:10, lineHeight:1.4 };

export function Percussion({ p, pos, partId, volume, pause }: Props) {
  const [echo,setEcho]=useState("");
  const cancel=useRef<(()=>void)|undefined>(undefined);
  useEffect(()=>()=>cancel.current?.(),[]);
  function onSound(midi:number) {
    cancel.current?.();
    setEcho("");
    try {
      if (volume>0) pause();
      cancel.current=probeHit(midi,volume,message=>{
        cancel.current=undefined;
        setEcho(message);
      }).cancel;
    } catch (error) {
      setEcho(error instanceof Error && !(error instanceof DOMException) ?
        error.message : "Ative o áudio e confira a saída.");
    }
  }
  const inst = instrumentFor(p, partId);
  const saved = inst.kit ?? [];
  const [action, setAction] = useState<Action>(saved.length ? "insert" : "add");
  const [selected, setSelected] = useState(saved[0]?.id ?? "");
  const [newId] = useState(()=>crypto.randomUUID());
  const [draft, setDraft] = useState(()=>saved[0] ? fields(saved[0]) : newFields(inst));
  const [confirmed, setConfirmed] = useState(false);
  const editing = action === "add" || action === "edit";
  const id = action === "add" ? newId : selected;

  function choose(next: Action, key = selected) {
    setEcho("");
    setAction(next);
    setSelected(key);
    setDraft(next === "add" ? newFields(inst) : fields(hitById(inst,key)));
    setConfirmed(false);
  }
  function control(name: keyof Fields) {
    return {
      name, value:draft[name], style:fieldStyle,
      onChange: (e: {target: {value:string}}) => {
        const value = e.target.value;
        setDraft(previous=>({ ...previous, [name]:value }));
        setConfirmed(false);
      },
    };
  }
  const preview = useMemo(()=>{
    try {
      if (action === "insert") return { hit:hitById(inst,id), instrument:inst };
      const result = previewKit(p, partId, edit(action,id,draft));
      return { result, instrument:result.profile, hit:result.profile.kit!.find(item=>item.id===id) };
    } catch (error) {
      return { error:error instanceof Error ? error.message : "Confira a técnica." };
    }
  }, [action, id, draft, inst, p, partId]);
  const occupied=action==="insert" && preview.hit ? replacement(p,pos,inst,preview.hit) : undefined;
  return <>
    <p>{inst.name} · {inst.lines === 1 ? "Uma linha" : (inst.lines ?? 5) + " linhas"}.
      A pré-escuta toca uma referência sintetizada e preserva a partitura.</p>
    <label style={{minWidth:0}}>Operação
      <select name="hitAction" style={fieldStyle} value={action} onChange={e=>choose(e.target.value as Action)}>
        {saved.length > 0 && <option value="insert">Escrever golpe</option>}
        {saved.length > 0 && <option value="edit">Editar técnica</option>}
        <option value="add">Adicionar técnica</option>
        {saved.length > 1 && <option value="remove">Retirar técnica</option>}
      </select>
    </label>
    {action === "add" ? <input type="hidden" name="hit" value={newId}/> :
      <label style={{minWidth:0}}>Golpe
        <select name="hit" value={selected} style={fieldStyle} onChange={e=>choose(action,e.target.value)}>
          {saved.map(item=><option key={item.id} value={item.id}>{item.name} · linha {item.line}</option>)}
        </select>
      </label>}
    {editing && <>
      <label>Nome da técnica<input {...control("hitName")} maxLength={100} required/></label>
      <div style={row}>
        <label>Linha da pauta<input {...control("hitLine")} type="number" min={1} max={inst.lines ?? 5} required/></label>
        <label>Cabeça<select {...control("hitHead")}>
          {Object.entries(heads).map(([code,label])=><option key={code} value={code}>{label}</option>)}
        </select></label>
        <label>Entrada MIDI<input {...control("hitInput")} type="number" min={0} max={127} placeholder="Igual à saída"/></label>
        <label>Som de saída<input {...control("hitMidi")} type="number" min={0} max={127} required/></label>
        <label>Voz de entrada<select {...control("hitVoice")}>
          <option value="">Voz ativa</option>
          {[1,2,3,4,5,6,7,8].map(n=><option key={n} value={n}>Voz {n}</option>)}
        </select></label>
        <label>Haste<select {...control("hitStem")}>
          <option value="">Automática</option><option value="up">Para cima</option><option value="down">Para baixo</option>
        </select></label>
      </div>
    </>}
    <div aria-live="polite" style={{ minWidth:0, overflowWrap:"anywhere" }}>
      {preview.error && <p role="alert">{preview.error}</p>}
      {preview.hit && <p>{description(preview.hit)}</p>}
      {preview.result && action === "edit" && <p>Golpes vinculados nesta parte · {preview.result.linked}.</p>}
    </div>
    {occupied && (occupied.error ? <p role="alert">{occupied.error}</p> :
      <div key={occupied.value} className="hit-confirmation">
        <strong role="status">{occupied.where}</strong>
        <label style={checkLabel}><input type="checkbox" required name="replaceHit"
          value={occupied.value} style={checkStyle}/>{occupied.label}</label>
      </div>)}
    {action !== "remove" && <button type="button" className="outline" disabled={!preview.hit}
      onClick={()=>{ if (preview.instrument && preview.hit) previewHit(preview.instrument,id,onSound); }}>
      <Volume2 size={17}/> Pré-escutar golpe
    </button>}
    {action !== "insert" && <p>Confirme para guardar um mapa pessoal nesta parte sem inserir notas.
      A voz e a haste escolhidas valem para os próximos golpes.</p>}
    {preview.result?.requiresConfirmation && <label style={checkLabel}>
      <input type="checkbox" name="applyLinked" style={checkStyle} checked={confirmed} required
        onChange={e=>setConfirmed(e.target.checked)}/>
      Atualizar os golpes já escritos nesta parte de acordo com a nova linha, cabeça e saída MIDI
    </label>}
    {action === "remove" && preview.result && <label style={checkLabel}>
      <input type="checkbox" name="confirmRemove" style={checkStyle} checked={confirmed} required
        onChange={e=>setConfirmed(e.target.checked)}/>
      Retirar esta técnica do mapa desta parte
    </label>}
    {echo && <p role="status">{echo}</p>}
    <Legend inst={inst} onSound={onSound}/>
  </>;
}
