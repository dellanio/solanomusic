import { useState } from "react";
import { diagramGeometry, parseChord, validateDiagram, type ChordDiagramData } from "../../core/harmony";
import { catalog, profile, type Instrument } from "../../core/instruments/profile";
import type { MusicEvent } from "../../core/model";

type Note = Extract<MusicEvent,{kind:"note"}>;
type Props = { event:MusicEvent; instrument:Instrument };
type Fields = (key:string)=>string;
type Reference = {strings:number[]; capo:number; frets:number};

const tunings=catalog.filter(p=>p.strings?.length);
const checkStyle={width:21,height:21,minHeight:21,padding:0,margin:0,flexShrink:0};
const checkLabel={display:"flex",alignItems:"center",gap:10,minHeight:32};
const pair={display:"grid",gridTemplateColumns:"repeat(2,minmax(0,1fr))",gap:12};

function reference(key:string, instrument:Instrument, saved?:ChordDiagramData):Reference {
  if (key==="saved" && saved) return {strings:saved.strings,capo:saved.capo,frets:48};
  const source=key==="" || key==="current"
    ? (instrument.strings ? instrument : profile("guitar"))
    : tunings.find(item=>item.id===key);
  if (!source?.strings) throw new Error("Escolha uma afinação para o diagrama.");
  return {strings:source.strings,capo:source.capo ?? 0,frets:source.frets ?? 48};
}

function integer(raw:string) {
  if (!/^\d{1,3}$/.test(raw)) throw new Error("Preencha os números do diagrama. Use x para abafar uma corda.");
  return Number(raw);
}

function readDiagram(get:Fields,instrument:Instrument,saved?:ChordDiagramData) {
  const base=reference(get("tuning"),instrument,saved);
  const capo=integer(get("capo") || String(base.capo));
  const firstFret=integer(get("firstFret"));
  const strings=base.strings.map((pitch,i)=>integer(get("pitch"+(i+1)) || String(pitch)));
  const frets=strings.map((_,i)=>{
    const value=get("fret"+(i+1));
    return /^[xX×]$/.test(value) ? null : integer(value);
  });
  const fingers=strings.map((_,i)=>{
    const value=get("finger"+(i+1));
    return value ? integer(value) : null;
  });
  if (firstFret+capo>base.frets || frets.some(f=>f!==null && f+capo>base.frets)) {
    throw new Error("O perfil escolhido tem "+base.frets+" casas. Confira o capotraste e a posição.");
  }
  const barre=get("barre") ? {
    from:integer(get("barreFrom")), to:integer(get("barreTo")),
    fret:integer(get("barreFret")), finger:integer(get("barreFinger")),
  } : undefined;
  return validateDiagram({strings,capo,firstFret,frets,fingers,...(barre ? {barre} : {})});
}

function needsReview(note:Note, value:string, diagram:boolean) {
  return (diagram && note.diagram && (note.chordReview || note.chord!==value)) ||
    (note.chordReview && note.chordReview.reason!=="diagram" && value===note.chord);
}

/** Só tocar na cópia do editor depois de validar todos os campos do formulário. */
export function applyChord(note:Note, instrument:Instrument, data:FormData):void {
  const value=String(data.get("value") ?? "");
  if (value.length>128) throw new Error("Use no máximo 128 caracteres na cifra.");
  const get:Fields=key=>String(data.get(key) ?? "").trim();
  if (get("diagram") && !value.trim()) throw new Error("Indique uma cifra para o diagrama.");
  const diagram=get("diagram") ? readDiagram(get,instrument,note.diagram) : null;
  if (needsReview(note,value,!!diagram) && !get("reviewed")) {
    throw new Error("Confirme a revisão da cifra e da digitação antes de gravar.");
  }
  const parsed=parseChord(value);
  if (value.trim()) note.chord=value;
  else delete note.chord;
  if (parsed) note.chordAnalysis=parsed;
  else delete note.chordAnalysis;
  if (diagram) note.diagram=diagram;
  else delete note.diagram;
  delete note.chordReview;
}

export function ChordDiagram({diagram,width=176}:{diagram:ChordDiagramData;width?:number}) {
  const g=diagramGeometry(diagram);
  const bar=g.barre;
  const ink="#123536", accent="#00695e";
  return <svg role="img" aria-label={g.label} width={width} viewBox={"0 0 "+g.width+" "+g.height}
      style={{display:"block",maxHeight:192,maxWidth:"100%",margin:"0 auto"}}
      fontSize={12} fontWeight={650} textAnchor="middle" fill={ink}>
    <title>{g.label}</title>
    <line x1={g.left} x2={g.right} y1={g.top} y2={g.top} stroke={ink} strokeWidth={diagram.firstFret===1 ? 4 : 1}/>
    {g.rows.map(row=><line key={row.fret} x1={g.left} x2={g.right}
      y1={row.y+g.step/2} y2={row.y+g.step/2} stroke={ink}/>)}
    <text x={14} y={g.rows[0]!.y+4}>{diagram.firstFret}ª</text>
    {g.columns.map(c=><g key={c.string}>
      <line x1={c.x} x2={c.x} y1={g.top} y2={g.bottom} stroke={ink}/>
      {c.fret===null ? <text x={c.x} y={g.headerY+5} fontSize={17}>×</text>
        : c.fret===0 && <circle cx={c.x} cy={g.headerY} r={5} fill="none" stroke={ink} strokeWidth={2}/>}
    </g>)}
    {bar && <line x1={bar.x1} x2={bar.x2} y1={bar.y} y2={bar.y} strokeWidth={18} stroke={accent} strokeLinecap="round"/>}
    {g.dots.map(dot=><g key={dot.string}>
      <circle cx={dot.x} cy={dot.y} r={9.5} fill={accent}/>
      {dot.finger && !(bar && dot.y===bar.y && dot.x>=bar.x1 && dot.x<=bar.x2) && <text x={dot.x} y={dot.y+4} fill="white">{dot.finger}</text>}
    </g>)}
    {bar && <text x={(bar.x1+bar.x2)/2} y={bar.y+4} fill="white">{bar.finger}</text>}
  </svg>;
}

function initialFields(tuning:string, base:Reference, saved?:ChordDiagramData) {
  const values:Record<string,string>={
    tuning, capo:String(base.capo), firstFret:String(saved?.firstFret ?? 1),
    barre:saved?.barre ? "on" : "", barreFrom:String(saved?.barre?.from ?? 1),
    barreTo:String(saved?.barre?.to ?? base.strings.length), barreFret:String(saved?.barre?.fret ?? 1),
    barreFinger:String(saved?.barre?.finger ?? 1),
  };
  base.strings.forEach((pitch,i)=>{
    values["pitch"+(i+1)]=String(pitch);
    values["fret"+(i+1)]=String(saved?.frets[i] ?? "x");
    values["finger"+(i+1)]=String(saved?.fingers[i] ?? "");
  });
  return values;
}

function SymbolReading({value}:{value:string}) {
  const parsed=parseChord(value);
  return <p aria-live="polite" style={{fontSize:15,overflowWrap:"anywhere",minWidth:0}}>
    {!value.trim() ? "Use letras ou nomes latinos. Indique o baixo depois da barra."
      : !parsed ? "Texto livre. Confira a grafia. Se mudar o tom, o texto ficará como foi digitado e pedirá revisão."
      : [
        "Fundamental "+parsed.root,
        parsed.quality && "qualidade "+parsed.quality,
        parsed.tensions.length ? "tensões "+parsed.tensions.join(", ") : "",
        parsed.alterations.length ? "alterações "+parsed.alterations.join(", ") : "",
        parsed.bass && "baixo "+parsed.bass,
      ].filter(Boolean).join(" · ")}
  </p>;
}

function Drawing({get,instrument,saved}:{get:Fields;instrument:Instrument;saved:ChordDiagramData|undefined}) {
  try {
    return <ChordDiagram diagram={readDiagram(get,instrument,saved)}/>;
  } catch (error) {
    return <p style={{fontSize:14}}>{error instanceof Error ? error.message : "Confira a digitação."}</p>;
  }
}

export function ChordFields({event,instrument}:Props) {
  const note=event.kind==="note" ? event : undefined;
  const saved=note?.diagram;
  const review=note?.chordReview;
  const [value,setValue]=useState(note?.chord ?? "");
  const [enabled,setEnabled]=useState(!!saved);
  const [values,setValues]=useState(()=>{
    const tuning=saved ? "saved" : "current";
    return initialFields(tuning,reference(tuning,instrument,saved),saved);
  });
  const get:Fields=key=>values[key] ?? "";
  const set=(key:string,text:string)=>setValues(prev=>({...prev,[key]:text}));
  const source=reference(get("tuning"),instrument,saved);
  const count=source.strings.length;
  function selectTuning(key:string) {
    setValues(initialFields(key,reference(key,instrument,saved),key==="saved" ? saved : undefined));
  }
  function numeric(key:string,min:number,max:number,label?:string,optional=false) {
    return <input type="number" inputMode="numeric" min={min} max={max} name={key}
      required={!optional} aria-label={label} style={{paddingInline:6,minWidth:0}}
      value={get(key)} onChange={e=>set(key,e.target.value)}/>;
  }
  const perString={display:"grid",gridTemplateColumns:"44px minmax(0,1.15fr) repeat(2,minmax(0,1fr))",
    gap:8,alignItems:"center",textAlign:"center" as const};
  return <>
    <label>Cifra
      <input name="value" value={value} maxLength={128} autoComplete="off" placeholder="Ré/Fá♯"
        onFocus={e=>e.currentTarget.select()} onChange={e=>setValue(e.target.value)}/>
    </label>
    <SymbolReading value={value}/>
    {review && <p role="status" style={{fontSize:15,overflowWrap:"anywhere"}}>
      <strong>Revisão após transposição de {review.semitones>0 ? "+" : ""}{review.semitones} semitons.</strong>{" "}
      {review.reason==="text" ? "O texto original foi mantido." : review.reason==="both"
        ? "O texto e a digitação permanecem como antes." : "A cifra mudou e o desenho mantém as casas anteriores."}{" "}
      Antes da transposição, a cifra era <strong>{review.original}</strong>.
    </p>}
    <label style={checkLabel}>
      <input type="checkbox" name="diagram" style={checkStyle} checked={enabled}
        onChange={e=>setEnabled(e.target.checked)}/>
      Incluir diagrama de acorde
    </label>
    {enabled && <>
      <div aria-live="polite">
        <Drawing get={get} instrument={instrument} saved={saved}/>
      </div>
      <label style={{minWidth:0}}>Afinação de referência
        <select name="tuning" value={get("tuning")} onChange={e=>selectTuning(e.target.value)} style={{minWidth:0}}>
          {saved && <option value="saved">Afinação salva no diagrama</option>}
          <option value="current">{instrument.strings ? instrument.name+" · pauta" : "Violão de seis cordas"}</option>
          {tunings.filter(p=>p.id!==(instrument.strings ? instrument.id : "guitar")).map(p=>
            <option key={p.id} value={p.id}>{p.name}</option>)}
        </select>
      </label>
      <p style={{fontSize:14}}>Trocar de referência reinicia a digitação aqui. A afinação da pauta continua a mesma.</p>
      <div style={pair}>
        <label>Primeira casa{numeric("firstFret",1,source.frets)}</label>
        <label>Capotraste{numeric("capo",0,source.frets)}</label>
      </div>
      <div role="group" aria-label="Afinação e posição das cordas" style={{minWidth:0}}>
        <p style={{fontSize:14,marginBottom:8}}>Afinação em MIDI antes do capotraste. Use x para abafar e 0 para corda solta. O dedo é opcional.</p>
        <div style={{...perString,fontSize:14,fontWeight:650}} aria-hidden="true">
          <span>Corda</span><span>MIDI</span><span>Casa</span><span>Dedo</span>
        </div>
        {source.strings.map((_,i)=>{
          const n=i+1;
          return <div key={n} style={perString}>
            <strong>{n}ª</strong>
            {numeric("pitch"+n,0,127,"MIDI da corda "+n)}
            <input type="text" aria-label={"Casa da corda "+n} name={"fret"+n} maxLength={2} required
              style={{paddingInline:6,minWidth:0}} value={get("fret"+n)}
              onChange={e=>set("fret"+n,e.target.value)}/>
            {numeric("finger"+n,1,4,"Dedo da corda "+n,true)}
          </div>;
        })}
      </div>
      {count>1 && <label style={checkLabel}>
        <input type="checkbox" name="barre" checked={!!get("barre")} style={checkStyle}
          onChange={e=>set("barre",e.target.checked ? "on" : "")}/>
        Usar pestana
      </label>}
      {!!get("barre") && <div style={pair}>
        <label>Da corda{numeric("barreFrom",1,count-1)}</label>
        <label>Até a corda{numeric("barreTo",2,count)}</label>
        <label>Casa da pestana{numeric("barreFret",1,source.frets)}</label>
        <label>Dedo da pestana{numeric("barreFinger",1,4)}</label>
      </div>}
    </>}
    {!!note && !!needsReview(note,value,enabled) && <label style={checkLabel}>
      <input type="checkbox" name="reviewed" required style={checkStyle}/>
      {enabled ? "Conferi a cifra e a digitação" : "Conferi o texto da cifra"}
    </label>}
  </>;
}
