import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, TriangleAlert } from "lucide-react";
import { partFor, staffs } from "../../core/model";
import { transposeChord } from "../../core/harmony";
import { keyFor } from "../../layout/part";
import { isSpacer, printedHands } from "../../layout/piano";
import { displayPitch } from "../../core/pitch";
import { Comparison, differs, type Location } from "./Comparison";
import { Listen } from "./Listen";
import type { MidiGrid, MidiPreview } from "../../workers/import/midi";
import { instrumentFor } from "../music";
import { Staff } from "../Staff";
import type { Preview } from "./reader.worker";
import type { PercussionEntry } from "../../workers/import/review";

const grids: Record<MidiGrid, string> = {
  8: "Colcheias", 12: "Tercinas de colcheias", 16: "Semicolcheias", 24: "Tercinas de semicolcheias", 32: "Fusas",
};
const amount = (n: number, one: string, many: string) => n.toLocaleString("pt-BR") + " " + (n === 1 ? one : many);

function MidiOptions({ midi, change }: { midi: MidiPreview; change: (grid: MidiGrid, splitAt?: number) => void }) {
  const selected = midi.alternatives.find(a => a.grid === midi.grid)!;
  const format = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
  return <div className="import-midi">
    <label>
      Quantização MIDI
      <select data-midi="grid" aria-label="Quantização MIDI" value={midi.grid}
        onChange={e => change(Number(e.target.value) as MidiGrid, midi.splitAt)}>
        {midi.alternatives.map(a => (
          <option value={a.grid} key={a.grid}>{grids[a.grid]} · 1/{a.grid}</option>
        ))}
      </select>
    </label>
    <p>{selected.changed ? amount(selected.changed, "nota ajustada", "notas ajustadas") +
      " · desvio total de " + format(selected.errorTicks) + (selected.errorTicks === 1 ? " pulso." : " pulsos.") :
      "Nenhum ataque ou fim de nota precisa mudar nesta grade."}</p>
    <table className="import-grids" aria-label="Comparação das grades MIDI">
      <thead><tr><th scope="col">Grade</th><th scope="col">Notas ajustadas</th><th scope="col">Desvio em pulsos</th></tr></thead>
      <tbody>{midi.alternatives.map(a => (
        <tr key={a.grid} aria-current={midi.grid === a.grid ? "true" : undefined}>
          <th scope="row">1/{a.grid} · {a.grid % 3 === 0 ? "Ternária" : "Reta"}</th>
          <td>{format(a.changed)}</td><td>{format(a.errorTicks)}</td>
        </tr>
      ))}</tbody>
    </table>
    <p>O desvio soma os ajustes de início e fim das notas, em valor absoluto.</p>
    <label>
      Divisão de mãos
      <select aria-label="Divisão de mãos" data-midi="hands" value={midi.splitAt ?? ""}
        onChange={e => change(midi.grid, e.target.value ? Number(e.target.value) : undefined)}>
        <option value="">Uma pauta por canal</option>
        <option value={60}>Dó4 · MIDI 60</option>
        {Array.from({ length: 127 }, (_, i) => i + 1).filter(value => value !== 60).map(value =>
          <option key={value} value={value}>{displayPitch(value, { writtenOffset: 0 }, "concert")} · MIDI {value}</option>)}
      </select>
    </label>
    <p>A mão direita começa na altura escolhida. Notas mais graves vão para a esquerda.
      A divisão vale para canais melódicos com notas dos dois lados.</p>
    <ul aria-label="Faixas MIDI">
      {midi.tracks.map((track, i) => <li key={i}>
        <strong>{track.name}</strong>
        <span>{track.channels.length ? (track.channels.length === 1 ? "Canal " : "Canais ") +
          track.channels.join(", ") : "Sem notas"}{track.percussion && " · Percussão"}
          {track.notes > 0 && " · " + amount(track.notes, "nota", "notas")}</span>
        {track.parts.filter(p => p.splitAt).map(p => <span key={p.partId}>Canal {p.channel} · duas mãos</span>)}
      </li>)}
    </ul>
  </div>;
}

function keyName(key: string) {
  const tone = ["Dó", "Ré", "Mi", "Fá", "Sol", "Lá", "Si"]["CDEFGAB".indexOf(key[0]!)] ?? key;
  const accidental = key.includes("#") ? " sustenido" : key.includes("b") ? " bemol" : "";
  return tone + accidental + (key.endsWith("m") ? " menor" : " maior");
}

function PercussionMap({ entries, bar }: { entries: PercussionEntry[]; bar: number }) {
  return <details className="import-map">
    <summary>Mapa de percussão · compasso {bar + 1}</summary>
    <ul aria-label="Destinos dos golpes">
      {entries.map((entry, i) => (
        <li key={i}>
          <strong>{entry.name} · MIDI {entry.midi}</strong>
          <span>Voz {entry.voice} · {amount(entry.count, "golpe", "golpes")}</span>
          {entry.linked ? <span>Linha {entry.line} · cabeça {entry.head}</span> :
            <span className="import-unmapped">{entry.result === null ? "Ausente na cópia." :
              "Sem vínculo gráfico. " + (entry.midi === entry.result ? "Som preservado." : "Cópia em MIDI " + entry.result + ".")}
            </span>}
        </li>
      ))}
    </ul>
  </details>;
}

type Cursor = { index: number; bar: number };
function Sample({ preview, cursor, onMove }: { preview: Preview; cursor: Cursor; onMove: (next: Cursor) => void }) {
  const { project } = preview;
  const all = staffs(project.score);
  const { index, bar } = cursor;
  const setIndex = (index: number) => onMove({ index, bar });
  const setBar = (bar: number) => onMove({ index, bar });
  const line = all[index] ?? all[0]!;
  const profile = instrumentFor(project, line.id);
  const part = partFor(project.score, line.id);
  const offset = project.layouts.view === "written" ? profile.writtenOffset : 0;
  const partIndex = project.score.parts.indexOf(part);
  const staffNumber = part.id === line.id ? 1 : part.staves!.findIndex(staff => staff.id === line.id) + 2;
  const map = preview.report.parts[partIndex]!.measures[bar]!.percussionMap?.filter(hit => hit.staff === staffNumber);
  // Desenhar só a coluna escolhida. A pauta impressa pode receber notas da
  // outra mão, mas as vozes originais continuam intocadas na cópia.
  const pair = part.staves?.length === 1 ? [part, part.staves[0]!] : [line];
  const hands = printedHands(pair.map(s => ({
    id: s.id, partId: part.id, lower: s.id !== part.id, instrument: profile, offset, measures: [s.measures[bar]!],
  })));
  const active = { ...hands.find(s => s.id === line.id)!.measures[0]! };
  const breaks = new Set(project.layouts.breaks);
  for (let i = bar; i >= 0 && (!active.clef || !active.key); i--) {
    const preceding = line.measures[i]!;
    if (!active.clef && preceding.clef) active.clef = preceding.clef;
    if (!active.key && preceding.key) active.key = preceding.key;
    if (breaks.has(project.score.parts[0]!.measures[i]!.id)) break;
  }
  active.clef ??= line.id === part.id ? profile.clef ?? "treble" : "bass";
  active.key = profile.percussion ? "C" : keyFor(active.key ?? "C", offset);
  const signature = profile.percussion ? "Pauta de percussão" : "Armadura de " + keyName(active.key);
  const events = active.voices.flatMap(v => v.events);
  const description = events.filter(e => !isSpacer(e)).slice(0, 16).map(e => {
    if (e.kind === "rest") return e.hidden ? "pausa oculta" : "pausa";
    const sounds = [e.midi, ...(e.extra ?? [])].map(midi => {
      if (profile.percussion) return profile.kit?.find(hit => hit.midi === midi)?.name ?? "Golpe MIDI " + midi;
      const pitch = displayPitch(midi, profile, project.layouts.view);
      return offset ? pitch + " (som real " + displayPitch(midi, profile, "concert") + ")" : pitch;
    });
    return sounds.join(" e ") + (e.chord ? ", cifra " + transposeChord(e.chord, offset) : "");
  }).join(", ") || "Sem notas visíveis";
  const count = line.measures.length;
  const canDraw = events.length <= 64 && active.meter[0] <= 128;
  return <figure className="import-sample">
    <figcaption>
      {all.length > 1 ? (
        <select aria-label="Pauta da prévia" value={index} onChange={event => setIndex(Number(event.target.value))}>
          {all.map((staff, i) => <option key={staff.id} value={i}>
            {i + 1} · {instrumentFor(project, staff.id).name}
            {preview.format === "midi" && partFor(project.score, staff.id).staves?.length ?
              (staff.id === partFor(project.score, staff.id).id ? " · direita" : " · esquerda") : ""}
          </option>)}
        </select>
      ) : <strong>{profile.name}</strong>}
      <div className="import-bars">
        <button type="button" aria-label="Compasso anterior" aria-disabled={!bar} tabIndex={bar?0:-1}
          onClick={() => bar > 0 && setBar(bar - 1)}>
          <ChevronLeft size={18} />
        </button>
        <span role="status" aria-atomic="true">Compasso {bar + 1} de {count}</span>
        <button type="button" aria-label="Próximo compasso" aria-disabled={bar + 1 >= count} tabIndex={bar + 1 >= count?-1:0}
          onClick={() => bar + 1 < count && setBar(bar + 1)}>
          <ChevronRight size={18} />
        </button>
      </div>
    </figcaption>
    {canDraw ? (
      <div role="img" aria-label={profile.name + ", compasso " + (bar + 1) + ". " + signature + ". " + description}>
        <div inert>
          <Staff measures={[active]} voice={0} selected={[]} cursor={null} offset={offset}
            instrument={profile} showTab={Boolean(profile.strings)} onPick={() => {}} />
        </div>
      </div>
    ) : <p>Compasso denso demais para esta prévia. Primeiros eventos — {description}.</p>}
    <Listen project={project} part={part} bar={bar} key={line.id + ":" + bar} />
    {map?.length ? <PercussionMap entries={map} bar={bar} /> : null}
  </figure>;
}

export function Review({ preview, change }: {
  preview: Preview;
  change: (grid: MidiGrid, splitAt?: number) => void;
}) {
  const { result, losses, warnings } = preview.report;
  const review = !!(losses.length || warnings.length) || preview.report.parts.some(p => p.measures.some(differs));
  const [cursor, setCursor] = useState<Cursor>({ index: 0, bar: 0 });
  const sample = useRef<HTMLDivElement>(null);
  function jump(part: number, issue: Location) {
    const preceding = preview.project.score.parts.slice(0, part);
    const first = preceding.reduce((n, item) => n + 1 + (item.staves?.length ?? 0), 0);
    setCursor({ index: first + issue.staff - 1, bar: issue.measure - 1 });
    requestAnimationFrame(() => {
      sample.current?.focus({ preventScroll: true });
      sample.current?.scrollIntoView({ block: "nearest" });
    });
  }
  const format = preview.format === "midi" ?
    "MIDI tipo " + preview.version + " · " + preview.ppq + " pulsos por semínima" :
    "MusicXML " + preview.version + (preview.format === "mxl" ? " · MXL" : "");
  return <section aria-label="Prévia da importação" className="import-review">
    <header>
      <p>{review ? "Revisar" : "Importado"} · {format}</p>
      <h3>{preview.project.score.title}</h3>
      <p>{amount(result.parts, "parte", "partes")} · {amount(result.measures, "compasso", "compassos")} · {amount(result.notes, "nota", "notas")}</p>
    </header>
    {preview.format === "midi" && <MidiOptions midi={preview} change={change} />}
    <div ref={sample} tabIndex={-1} role="group" aria-label="Trecho da partitura">
      <Sample preview={preview} cursor={cursor} onMove={setCursor} />
    </div>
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
    {!warnings.length && !losses.length && <p>{review ?
      "Há diferenças por compasso. Compare as contagens antes de abrir." :
      "Nenhuma diferença nas verificações realizadas."}</p>}
    <Comparison preview={preview} jump={jump} />
  </section>;
}
