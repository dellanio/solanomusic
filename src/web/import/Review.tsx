import { useState } from "react";
import { ChevronLeft, ChevronRight, TriangleAlert } from "lucide-react";
import { staffs } from "../../core/model";
import { displayPitch } from "../../core/pitch";
import type { Counts } from "../../workers/import/diff";
import type { MidiGrid, MidiPreview } from "../../workers/import/midi";
import { instrumentFor } from "../music";
import { Staff } from "../Staff";
import type { Preview } from "./reader.worker";

const fields: Record<keyof Counts, string> = {
  parts: "Partes", measures: "Compassos", voices: "Vozes", notes: "Notas", chords: "Cifras",
  lyrics: "Sílabas de letra", dynamics: "Dinâmicas", ties: "Ligaduras", grace: "Ornamentos",
  percussion: "Golpes", tabs: "Posições de TAB", rests: "Pausas visíveis",
};
const grids: Record<MidiGrid, string> = {
  8: "Colcheias", 12: "Tercinas de colcheias", 16: "Semicolcheias", 24: "Tercinas de semicolcheias", 32: "Fusas",
};
const amount = (n: number, one: string, many: string) => n.toLocaleString("pt-BR") + " " + (n === 1 ? one : many);

function MidiOptions({ midi, change }: { midi: MidiPreview; change: (grid: MidiGrid) => void }) {
  const selected = midi.alternatives.find(a => a.grid === midi.grid)!;
  return <div className="import-midi">
    <label>
      Quantização MIDI
      <select aria-label="Quantização MIDI" value={midi.grid} onChange={e => change(Number(e.target.value) as MidiGrid)}>
        {midi.alternatives.map(a => (
          <option value={a.grid} key={a.grid}>{grids[a.grid]} · 1/{a.grid} · {amount(a.changed, "ajuste", "ajustes")}</option>
        ))}
      </select>
    </label>
    <p>{selected.changed ? amount(selected.changed, "nota ajustada", "notas ajustadas") +
      " · desvio total de " + selected.errorTicks.toLocaleString("pt-BR", { maximumFractionDigits: 2 }) + " pulsos." :
      "Nenhum ataque ou fim de nota precisa mudar nesta grade."}</p>
    <ul aria-label="Faixas MIDI">
      {midi.tracks.map((track, i) => <li key={i}>
        <strong>{track.name}</strong>
        <span>{track.channels.length ? (track.channels.length === 1 ? "Canal " : "Canais ") +
          track.channels.join(", ") : "Sem notas"}{track.percussion && " · Percussão"} · {amount(track.notes, "nota", "notas")}</span>
      </li>)}
    </ul>
  </div>;
}

function Sample({ preview }: { preview: Preview }) {
  const { project } = preview;
  const all = staffs(project.score);
  const [index, setIndex] = useState(0);
  const [bar, setBar] = useState(0);
  const line = all[index] ?? all[0]!;
  const profile = instrumentFor(project, line.id);
  const measure = line.measures[bar]!;
  const offset = project.layouts.view === "written" ? profile.writtenOffset : 0;
  const active = { ...measure };
  for (let i = bar; i >= 0 && (!active.clef || !active.key); i--) {
    const preceding = line.measures[i]!;
    if (!active.clef && preceding.clef) active.clef = preceding.clef;
    if (!active.key && preceding.key) active.key = preceding.key;
  }
  const events = active.voices.flatMap(v => v.events);
  const description = events.slice(0, 16).map(e =>
    e.kind === "rest" ? "pausa" : displayPitch(e.midi, profile, project.layouts.view)).join(", ");
  const count = line.measures.length;
  const canDraw = events.length <= 64 && active.meter[0] <= 128;
  return <figure className="import-sample">
    <figcaption>
      {all.length > 1 ? (
        <select aria-label="Pauta da prévia" value={index} onChange={event => setIndex(Number(event.target.value))}>
          {all.map((staff, i) => <option key={staff.id} value={i}>
            {i + 1} · {instrumentFor(project, staff.id).name}
          </option>)}
        </select>
      ) : <strong>{profile.name}</strong>}
      <div className="import-bars">
        <button type="button" aria-label="Compasso anterior" disabled={!bar} onClick={() => setBar(bar - 1)}>
          <ChevronLeft size={18} />
        </button>
        <span>Compasso {bar + 1} de {count}</span>
        <button type="button" aria-label="Próximo compasso" disabled={bar + 1 >= count} onClick={() => setBar(bar + 1)}>
          <ChevronRight size={18} />
        </button>
      </div>
    </figcaption>
    {canDraw ? (
      <div role="img" aria-label={profile.name + ", compasso " + (bar + 1) + ". " + description}>
        <div inert>
          <Staff measures={[active]} voice={0} selected={[]} cursor={null} offset={offset}
            instrument={profile} showTab={Boolean(profile.strings)} onPick={() => {}} />
        </div>
      </div>
    ) : <p>Compasso denso demais para esta prévia. Primeiros eventos — {description}.</p>}
  </figure>;
}

function Comparison({ preview }: { preview: Preview }) {
  const { source, result } = preview.report;
  const midi = preview.format === "midi";
  return <details className="import-comparison">
    <summary>Comparar contagens</summary>
    <table aria-label="Comparação da importação">
      <thead><tr><th scope="col">Elemento</th><th scope="col">Origem</th><th scope="col">Cópia</th></tr></thead>
      <tbody>
        {(Object.keys(fields) as (keyof Counts)[]).map(key => {
          const known = !midi || key === "notes" || key === "percussion";
          return <tr key={key} className={known && source[key] !== result[key] ? "changed" : undefined}>
            <th scope="row">{fields[key]}</th><td>{known ? source[key] : "—"}</td><td>{result[key]}</td>
          </tr>;
        })}
      </tbody>
    </table>
    <p>{midi ? "O traço indica uma contagem sem equivalente direto no MIDI. Notas longas podem virar notas ligadas." :
      "Uma contagem zero na origem não confirma uma perda. Compare com a edição anterior, se disponível."}</p>
  </details>;
}

export function Review({ preview, change }: {
  preview: Preview;
  change: (grid: MidiGrid) => void;
}) {
  const { result, losses, warnings } = preview.report;
  const format = preview.format === "midi" ?
    "MIDI tipo " + preview.version + " · " + preview.ppq + " pulsos por semínima" :
    "MusicXML " + preview.version + (preview.format === "mxl" ? " · MXL" : "");
  return <section aria-label="Prévia da importação" className="import-review">
    <header>
      <p>{format}</p>
      <h3>{preview.project.score.title}</h3>
      <p>{amount(result.parts, "parte", "partes")} · {amount(result.measures, "compasso", "compassos")} · {amount(result.notes, "nota", "notas")}</p>
    </header>
    {preview.format === "midi" && <MidiOptions midi={preview} change={change} />}
    <Sample preview={preview} />
    {losses.length > 0 && (
      <div className="import-loss">
        <strong><TriangleAlert size={18} aria-hidden="true" /> Perdas na conversão</strong>
        <ul>{losses.map((message, i) => <li key={i}>{message}</li>)}</ul>
      </div>
    )}
    {warnings.length > 0 && <div className="import-hints">
      <strong>Confira antes de abrir</strong>
      <p>{warnings[0]}</p>
      {warnings.length > 1 && <details>
        <summary>{amount(warnings.length - 1, "outro aviso", "outros avisos")}</summary>
        <ul>{warnings.slice(1).map((message, i) => <li key={i}>{message}</li>)}</ul>
      </details>}
    </div>}
    {!warnings.length && !losses.length && <p>Nenhuma diferença nas verificações realizadas.</p>}
    <Comparison preview={preview} />
  </section>;
}
