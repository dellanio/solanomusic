import { useMemo, useState } from "react";
import type { Project } from "../../core/archive";
import { measureLabel } from "../../core/measures";
import type { Measure } from "../../core/model";
import {
  previewTransposition, targetKeys, transposeMusic, transposeReference,
  type Transposition, type TranspositionPreview,
} from "../../core/transposition";
import { keyFor } from "../../layout/part";
import { spellPitch } from "../engrave";

type Fields = {
  mode: string; scope: string; value: string; direction: string; target: string;
  start: string; end: string; spelling: string;
  keys: boolean; chords: boolean; allowUnfingered: boolean;
};

function initial(p: Project): Fields {
  return {
    mode: "interval", scope: "score", value: "2", direction: "nearest", target: "",
    start: "1", end: String(p.score.parts[0]!.measures.length), spelling: "auto",
    keys: true, chords: true, allowUnfingered: false,
  };
}

function options(partId: string, f: Fields): Transposition {
  if (f.scope !== "score" && f.scope !== "part") throw new Error("Escolha a grade ou a parte atual.");
  const { direction, spelling } = f;
  if (spelling !== "auto" && spelling !== "flat" && spelling !== "sharp")
    throw new Error("Escolha a grafia das notas.");
  const selection = {
    ...(f.scope === "part" ? { partId } : {}),
    start: Number(f.start) - 1, end: Number(f.end) - 1,
    keys: f.keys, chords: f.chords, allowUnfingered: f.allowUnfingered,
  };
  if (f.mode === "key") {
    if (direction !== "up" && direction !== "down" && direction !== "nearest")
      throw new Error("Escolha a direção do intervalo.");
    return { ...selection, spelling, direction, target: f.target };
  }
  if (f.mode !== "interval" || !f.value.trim()) throw new Error("Informe o intervalo em semitons.");
  return { ...selection, spelling, semitones: Number(f.value) };
}

/** O campo value sozinho continua representando um intervalo assinado na grade. */
export function transposeForm(p: Project, partId: string, data: FormData) {
  const defaults = initial(p);
  const get = (name: string, fallback: string) => String(data.get(name) ?? fallback);
  const legacy = !data.has("mode");
  const fields: Fields = {
    value: get("value", ""), mode: get("mode", defaults.mode), scope: get("scope", defaults.scope),
    start: get("start", defaults.start), end: get("end", defaults.end),
    direction: get("direction", defaults.direction), target: get("target", defaults.target),
    spelling: get("spelling", defaults.spelling), keys: legacy || data.has("keys"),
    chords: legacy || data.has("chords"), allowUnfingered: data.has("allowUnfingered"),
  };
  return transposeMusic(p, options(partId, fields));
}

const names: Record<string,string> = { C:"Dó", D:"Ré", E:"Mi", F:"Fá", G:"Sol", A:"Lá", B:"Si" };
function latin(note: string) {
  return names[note[0]!.toUpperCase()]! + note.slice(1).replaceAll("#", "♯").replaceAll("b", "♭");
}
function keyName(key: string) {
  return key.endsWith("m") ? latin(key.slice(0, -1)) + " menor" : latin(key) + " maior";
}
function pitchName(midi: number, key: string, sign?: string) {
  const [step, octave] = spellPitch(midi, key, sign).key.split("/");
  return latin(step!) + octave;
}

function Sample({ sample }: { sample: NonNullable<TranspositionPreview["sample"]> }) {
  const { before, after, writtenBefore, writtenAfter, keyBefore, keyAfter, signBefore, signAfter } = sample;
  const offset = writtenBefore - before;
  return <>
    <div><b>{sample.instrument}</b></div>
    <div>Som real {pitchName(before,keyBefore,signBefore)} → {pitchName(after,keyAfter,signAfter)} · MIDI {before} → {after}</div>
    {offset !== 0 && <div>Escrita {pitchName(writtenBefore,keyFor(keyBefore,offset),signBefore)} → {pitchName(writtenAfter,keyFor(keyAfter,offset),signAfter)} · {writtenBefore} → {writtenAfter}</div>}
  </>;
}

function where(bars: Measure[], point: { instrument: string; measure: number; pitch: number }) {
  return point.instrument + ", compasso " + measureLabel(bars, point.measure - 1) + ", MIDI " + point.pitch + ".";
}

function Summary({ result, fields, bars }: { result: TranspositionPreview; fields: Fields; bars: Measure[] }) {
  const { semitones, sample, sampleChord, sourceKey, resultKey, parts, start, end } = result;
  const interval = (semitones > 0 ? "+" : "−") + Math.abs(semitones) +
    (Math.abs(semitones) === 1 ? " semitom" : " semitons");
  return <>
    <div><strong>Prévia · {interval}</strong></div>
    <div>{start === end ? "Compasso " + measureLabel(bars, start) : "Compassos " + measureLabel(bars, start) + " a " + measureLabel(bars, end)}
      {" · "}{parts} {parts === 1 ? "parte" : "partes"} · {result.notes} {result.notes === 1 ? "evento" : "eventos"} de nota</div>
    <div>{fields.keys ? keyName(sourceKey) + " → " + keyName(resultKey) : "Armaduras mantidas"}</div>
    {sample && <Sample sample={sample}/>}
    {!fields.chords ? <div>Cifras e diagramas mantidos.</div> : sampleChord &&
      <div>Cifra {sampleChord.before} → {sampleChord.after}</div>}
    {result.skipped > 0 && <div>Percussão sem altura definida preservada.</div>}
    {result.reviews > 0 && <div>Revise {result.reviews} {result.reviews === 1 ? "cifra ou diagrama" : "cifras ou diagramas"}.
      O texto livre e as posições dos diagramas permanecem iguais.</div>}
    {result.firstRange && <div>Fora da extensão sugerida · {result.warning + result.outside}.
      {result.outside > 0 && " Além da extensão absoluta · " + result.outside + "."}
      {" "}{where(bars, result.firstRange)}</div>}
    {result.tabs > 0 && <div>TAB · {result.tabs - result.missingTabs} de {result.tabs} posições disponíveis.
      {result.firstMissing && " Sem posição em " + where(bars, result.firstMissing)}</div>}
  </>;
}

const pair = { display:"grid", gridTemplateColumns:"repeat(2, minmax(0, 1fr))", gap:12 };
const checkStyle = { width:22, height:22, minHeight:22, padding:0, margin:0, flexShrink:0 };
const checkLabel = { display:"flex", alignItems:"center", gap:10, minHeight:34 };
const fieldStyle = { minWidth:0, maxWidth:"100%", paddingInline:8 };

type Props = { p: Project; partId: string; index: number };

export function Transpose({ p, partId, index }: Props) {
  const [draft, setDraft] = useState(() => initial(p));
  const bars = p.score.parts[0]!.measures;
  const count = bars.length;
  function change(values: Partial<Fields>) {
    setDraft(previous => ({ ...previous, allowUnfingered:false, ...values }));
  }

  const reference = useMemo(() => {
    try {
      return transposeReference(p, draft.scope === "part" ? partId : undefined, Number(draft.start) - 1);
    } catch {
      // Manter os controles editáveis enquanto a prévia explica o erro.
      return "C";
    }
  }, [p, partId, draft.scope, draft.start]);
  const choices = targetKeys(reference);
  const fallback = reference.endsWith("m") ? (reference === "Bm" ? "Am" : "Bm") : reference === "D" ? "C" : "D";
  const target = choices.includes(draft.target) ? draft.target : fallback;
  const preview = useMemo(() => {
    try {
      return { result: previewTransposition(p, options(partId, { ...draft, target })) };
    } catch (error) {
      return { error: error instanceof Error ? error.message : "Confira o trecho a transpor." };
    }
  }, [p, partId, draft, target]);

  const byKey = draft.mode === "key";
  const direction = Number(draft.value) < 0 ? "down" : "up";
  return <>
    <section data-transpose-preview="" aria-label="Prévia da transposição" aria-live="polite" aria-atomic="true"
      style={{ minWidth:0, background:"#edf6f4", color:"#123c36", borderRadius:12, padding:12,
        lineHeight:1.45, fontSize:15, overflowWrap:"anywhere" }}>
      {preview.result ? <Summary result={preview.result} fields={draft} bars={bars}/> : <strong>{preview.error}</strong>}
    </section>
    {!byKey && <div style={pair}>
      <label>Semitons
        <input name="value" type="number" min={-24} max={24} step={1} required value={draft.value}
          style={fieldStyle} onFocus={e=>e.currentTarget.select()} onChange={e=>change({ value:e.target.value })}/>
      </label>
      <label>Direção
        <select name="stepDirection" value={direction} style={fieldStyle} onChange={e=>{
          const amount = Math.abs(Number(draft.value)) || 1;
          change({ value:String(e.target.value === "down" ? -amount : amount) });
        }}>
          <option value="up">Subir</option>
          <option value="down">Descer</option>
        </select>
      </label>
    </div>}
    <label style={{minWidth:0}}>Transpor por
      <select name="mode" value={draft.mode} style={fieldStyle} onChange={e=>change({ mode:e.target.value })}>
        <option value="interval">Intervalo em semitons</option>
        <option value="key">Tonalidade de destino</option>
      </select>
    </label>
    {byKey && <>
      <label style={{minWidth:0}}>Tonalidade de destino
        <select name="target" style={fieldStyle} value={target} onChange={e=>change({ target:e.target.value })}>
          {choices.map(key=><option key={key} value={key}>{keyName(key)} ({key})</option>)}
        </select>
      </label>
      <label style={{minWidth:0}}>Direção
        <select name="direction" style={fieldStyle} value={draft.direction} onChange={e=>change({ direction:e.target.value })}>
          <option value="nearest">Caminho mais curto</option>
          <option value="up">Subir</option>
          <option value="down">Descer</option>
        </select>
      </label>
      <p>Referência em som real · {keyName(reference)}. A primeira parte com altura definida determina o intervalo.
        As demais partes mantêm suas relações de altura.</p>
    </>}
    <label style={{minWidth:0}}>Escopo
      <select name="scope" value={draft.scope} style={fieldStyle} onChange={e=>change({ scope:e.target.value })}>
        <option value="score">Toda a grade</option>
        <option value="part">Parte atual</option>
      </select>
    </label>
    <div style={pair}>
      <label>Compasso inicial
        <input name="start" type="number" min={1} max={count} required value={draft.start}
          style={fieldStyle} onChange={e=>change({ start:e.target.value })}/>
      </label>
      <label>Compasso final
        <input name="end" type="number" min={1} max={count} required value={draft.end}
          style={fieldStyle} onChange={e=>change({ end:e.target.value })}/>
      </label>
    </div>
    {count > 1 && <button type="button" onClick={()=>change({ start:String(index+1), end:String(index+1) })}>
      Só o compasso atual · {measureLabel(bars, index)}
    </button>}
    <label style={{minWidth:0}}>Grafia
      <select name="spelling" value={draft.spelling} style={fieldStyle} onChange={e=>change({ spelling:e.target.value })}>
        <option value="auto">Seguir a tonalidade</option>
        <option value="sharp">Preferir sustenidos</option>
        <option value="flat">Preferir bemóis</option>
      </select>
    </label>
    <label style={checkLabel}>
      <input type="checkbox" name="keys" style={checkStyle} checked={draft.keys} onChange={e=>change({ keys:e.target.checked })}/>
      Transpor armaduras
    </label>
    <label style={checkLabel}>
      <input type="checkbox" name="chords" style={checkStyle} checked={draft.chords} onChange={e=>change({ chords:e.target.checked })}/>
      Transpor cifras reconhecidas
    </label>
    {!!preview.result?.missingTabs && <label style={checkLabel}>
      <input type="checkbox" name="allowUnfingered" style={checkStyle} required checked={draft.allowUnfingered}
        onChange={e=>change({ allowUnfingered:e.target.checked })}/>
      Manter o som transposto e deixar em branco as posições impossíveis na TAB
    </label>}
    <p>Contagem desde o primeiro compasso da grade. A confirmação altera o som das notas, dos acordes e dos ornamentos
      em uma revisão. Ritmo, vozes e letra permanecem iguais.</p>
  </>;
}
