import { useState } from "react";
import type { Project } from "../../core/archive";
import { staffs, type Staff } from "../../core/model";
import {
  previewVoices, type VoiceAction, type VoiceFilter, type VoiceMerge, type VoicePosition,
  type VoicePreview, type VoiceRange,
} from "../../core/polyphony";
import { fraction, type Fraction } from "../../core/time";
import { usePreviewFocus } from "../structure/usePreviewFocus";
import "../structure/measures.css";

type Props = {
  p: Project; staffId: string; index: number; voice: number; start: Fraction;
  onSelect: (position: VoicePosition) => void;
  onApply: (merge: VoiceMerge) => void;
  onCancel: () => void;
};

const filters: Record<VoiceFilter, string> = {
  notes: "Notas e acordes", rests: "Pausas visíveis", hidden: "Pausas ocultas", all: "Todos os eventos",
};

function offset(value: FormDataEntryValue | null) {
  const match = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(String(value));
  if (!match) throw new Error("Escreva uma fração de semibreve, como 0/1 ou 1/4.");
  return fraction(Number(match[1]), Number(match[2]));
}

function voiceName(line: Staff, index: number, voice: number) {
  const name = line.measures[index]?.voices[voice]?.name;
  return "Voz " + (voice + 1) + (name ? " · " + name : "");
}

function count(n: number, one: string, many = one + "s") {
  return n + " " + (n === 1 ? one : many);
}

function chords(project: Project, staffId: string, ids: string[]) {
  const affected = new Set(ids);
  let total = 0;
  const staff = staffs(project.score).find(s => s.id === staffId)!;
  for (const bar of staff.measures) for (const voice of bar.voices) for (const event of voice.events) {
    if (affected.has(event.id) && event.kind === "note" && event.extra?.length) total++;
  }
  return total;
}

type Review = { base: Project; range: VoiceRange; action: VoiceAction; result: VoicePreview };
function Summary({ review, line }: { review: Review; line: Staff }) {
  const { result, range, action } = review;
  const focus = usePreviewFocus(review);
  const { from, to, voices } = range;
  const name = (v: number) => voiceName(line, from.index, v);
  return <div ref={focus} className="ms-preview" tabIndex={-1} role="region" aria-label="Prévia das vozes">
    <strong>{voices.map(name).join(", ")}{action.kind === "merge" && " → " + name(action.target)}</strong>
    <p>Do compasso {from.index + 1} em {from.at.join("/")} até o compasso {to.index + 1} em {to.at.join("/")} (fim exclusivo).</p>
    {result.kind === "filter" && <>
      <p>{count(result.notes, "nota")} · {count(result.rests, "pausa visível", "pausas visíveis")} · {count(result.hidden, "pausa oculta", "pausas ocultas")}</p>
      <p>O próximo comando usará a seleção. Selecionar mantém a revisão atual.</p>
    </>}
    {result.kind === "merge" && <>
      <p>{count(result.moved, "nota movida", "notas movidas")} · {count(result.joined, "entrada simultânea", "entradas simultâneas")} · {count(chords(result.project, line.id, result.ids), "acorde")} no destino.</p>
      <p>As posições liberadas recebem pausas. As vozes continuam disponíveis e você pode desfazer a fusão em um passo.</p>
    </>}
    {result.kind === "blocked" && <>
      <strong>{count(result.conflicts.length, "conflito")} · a fusão está bloqueada</strong>
      {result.conflicts.map((issue, i) => <p key={i}>Compasso {issue.index + 1} · {voiceName(line, issue.index, issue.voice)} · {issue.at.join("/")} de semibreve. {issue.reason}</p>)}
    </>}
  </div>;
}

export function Polyphony({ p, staffId, index, voice, start, onSelect, onApply, onCancel }: Props) {
  const line = staffs(p.score).find(s => s.id === staffId)!;
  const bar = line.measures[index]!;
  const count = Math.min(8, line.measures.reduce((n,m) => Math.max(n, m.voices.length), 0));
  const numbers = Array.from({ length: count }, (_, i) => i);
  const [kind, setKind] = useState<VoiceAction["kind"]>("filter");
  const [review, setReview] = useState<Review>();
  const [error, setError] = useState("");
  const [confirmed, setConfirmed] = useState(false);
  const ready = review?.base === p ? review : undefined;
  const result = ready?.result;

  function reset() {
    setReview(undefined);
    setConfirmed(false);
    setError("");
  }
  function preview(form: HTMLFormElement | null) {
    reset();
    if (!form) return;
    try {
      const data = new FormData(form);
      const range: VoiceRange = {
        staffId, voices: data.getAll("voiceSource").map(v => Number(v) - 1),
        from: { index: Number(data.get("from")) - 1, at: offset(data.get("start")) },
        to: { index: Number(data.get("to")) - 1, at: offset(data.get("end")) },
      };
      const action: VoiceAction = kind === "merge"
        ? { kind, target: Number(data.get("voiceDest")) - 1 }
        : { kind, events: data.get("voiceFilter") as VoiceFilter };
      setReview({ base: p, range, action, result: previewVoices(p, range, action) });
    } catch (e) {
      setError(e instanceof Error && e.name !== "ZodError" ? e.message : "Confira o intervalo e as vozes.");
    }
  }
  return <section className="ms-structure" aria-label="Polifonia">
    <div className="ms-fields" onChange={reset}>
      <div>
        <label htmlFor="polyphony-operation">Operação</label>
        <select id="polyphony-operation" value={kind} onChange={e => setKind(e.target.value as VoiceAction["kind"])}>
          <option value="filter">Filtrar a seleção</option>
          <option value="merge">Fundir vozes</option>
        </select>
      </div>
      <div role="group" aria-label="Vozes de origem">
        <strong>Vozes de origem</strong>
        <div className="ms-pair">
          {numbers.map(v => <label className="ms-confirm" key={v}>
            <input type="checkbox" name="voiceSource" value={v + 1} defaultChecked={v === voice} />
            <span style={{overflowWrap:"anywhere"}}>{voiceName(line,index,v)}</span>
          </label>)}
        </div>
      </div>
      {kind === "filter" ? <div key="filter">
        <label htmlFor="polyphony-events">Tipo de evento</label>
        <select id="polyphony-events" name="voiceFilter">
          {Object.entries(filters).map(([value,label]) => <option value={value} key={value}>{label}</option>)}
        </select>
        <p>Selecione ataques dentro do trecho. Cada acorde conta como uma nota.</p>
      </div> : <div key="merge">
        <label htmlFor="polyphony-destination">Voz de destino</label>
        <select id="polyphony-destination" name="voiceDest" defaultValue={voice === 0 && count > 1 ? 2 : 1}>
          {numbers.map(v => <option value={v + 1} key={v}>{voiceName(line,index,v)}</option>)}
        </select>
        <p>Deixe o destino fora da origem. Notas simultâneas de mesma duração podem formar um acorde.</p>
      </div>}
      <div className="ms-pair">
        <label>Compasso inicial<input name="from" type="number" min={1} max={line.measures.length} defaultValue={index + 1} /></label>
        <label>Início no compasso<input name="start" defaultValue={start.join("/")} /></label>
        <label>Compasso final<input name="to" type="number" min={1} max={line.measures.length} defaultValue={index + 1} /></label>
        <label>Fim no compasso<input name="end" defaultValue={(bar.pickup ?? bar.meter).join("/")} /></label>
      </div>
      <p>Use frações de semibreve. Em 4/4, o primeiro tempo começa em 0/1 e o segundo em 1/4.</p>
    </div>
    {error && <p role="alert">{error}</p>}
    {ready && <Summary review={ready} line={line} />}
    {result?.kind === "merge" && <label className="ms-confirm">
      <input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
      Confirmo a fusão das vozes no intervalo indicado.
    </label>}
    <div className="modal-actions">
      <button type="button" onClick={onCancel}>Cancelar</button>
      {result?.kind === "filter" ? <button type="button" className="primary"
        onClick={() => onSelect({ voiceId: result.voiceId, start: result.start, ids: result.ids })}>Selecionar eventos</button> :
        result?.kind === "merge" ? <button type="button" className="primary" disabled={!confirmed}
          onClick={() => onApply(result)}>Fundir vozes</button> :
        <button type="button" className="primary" onClick={e => preview(e.currentTarget.form)}>Ver prévia</button>}
    </div>
  </section>;
}
