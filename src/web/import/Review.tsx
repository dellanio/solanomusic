import { useRef, useState } from "react";
import { ChevronLeft, ChevronRight, TriangleAlert } from "lucide-react";
import { partFor, staffs } from "../../core/model";
import { transposeChord } from "../../core/harmony";
import { keyFor } from "../../layout/part";
import { isSpacer, printedHands } from "../../layout/piano";
import { displayPitch } from "../../core/pitch";
import type { Counts } from "../../workers/import/diff";
import type { Difference, PartReview } from "../../workers/import/xml-review";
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
          <option value={a.grid} key={a.grid}>{grids[a.grid]} · 1/{a.grid}</option>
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

function keyName(key: string) {
  const tone = ["Dó", "Ré", "Mi", "Fá", "Sol", "Lá", "Si"]["CDEFGAB".indexOf(key[0]!)] ?? key;
  const accidental = key.includes("#") ? " sustenido" : key.includes("b") ? " bemol" : "";
  return tone + accidental + (key.endsWith("m") ? " menor" : " maior");
}

type Cursor = { index: number; bar: number };
type Jump = (part: number, issue: Difference) => void;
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
      <div role="img" aria-label={profile.name + ", compasso " + (bar + 1) + ". " + signature + ". " + description}>
        <div inert>
          <Staff measures={[active]} voice={0} selected={[]} cursor={null} offset={offset}
            instrument={profile} showTab={Boolean(profile.strings)} onPick={() => {}} />
        </div>
      </div>
    ) : <p>Compasso denso demais para esta prévia. Primeiros eventos — {description}.</p>}
  </figure>;
}

const kinds: Record<Difference["kind"], string> = {
  anchors: "Âncoras", durations: "Durações", pitches: "Alturas reais em MIDI",
  directions: "Apoios das indicações", measureLengths: "Durações de compasso",
  links: "Cifras, letra, TAB, dinâmicas e ligaduras",
};

const signs: Record<NonNullable<Difference["field"]>, string> = {
  chords: fields.chords, lyrics: fields.lyrics, tabs: fields.tabs, dynamics: fields.dynamics,
  ties: "Ligaduras de duração", tieStops: "Fins de ligadura de duração",
  slurs: "Ligaduras de expressão", slurStops: "Fins de ligadura de expressão",
};

function Checks({ part, number, jump }: { part: PartReview; number: number; jump: Jump }) {
  return <div className="import-checks" aria-live="polite">
    <h4>Conferência musical</h4>
    <p>Inícios e durações em frações de semibreve. O traço indica um valor ausente.</p>
    <ul>
      {(Object.keys(kinds) as Difference["kind"][]).map(key => {
        const { checked, changed } = part.checks[key];
        return <li key={key}>{kinds[key]} · {amount(checked, "verificação", "verificações")},{" "}
          {amount(changed, "diferença", "diferenças")}</li>;
      })}
    </ul>
    {part.issues.map((issue, i, list) => {
      const { staff, measure, voice } = issue;
      const first = list.findIndex(item => item.staff === staff && item.measure === measure) === i;
      const otherStaff = list.some(item => item.staff !== staff && item.measure === measure);
      return <div key={i} className="import-difference">
        <strong>{issue.field ? signs[issue.field] : kinds[issue.kind]} · compasso {measure}</strong>
        <p>Pauta {staff}{voice && " · voz " + voice} · origem {issue.source} · cópia {issue.result}</p>
        {first && <button type="button" className="outline" onClick={() => jump(number - 1, issue)}>
          Revisar compasso {measure} da parte {number}{otherStaff && ", pauta " + staff}
        </button>}
      </div>;
    })}
    {!!part.omitted && <p>Mais {amount(part.omitted, "diferença incluída", "diferenças incluídas")} nos totais.</p>}
  </div>;
}

function Comparison({ preview, jump }: { preview: Preview; jump: Jump }) {
  const [selected, setSelected] = useState(0);
  const parts = preview.format === "midi" ? [] : preview.report.parts;
  const part = parts[selected - 1];
  const { source, result } = part ?? preview.report;
  const midi = preview.format === "midi";
  return <details className="import-comparison">
    <summary>Comparar contagens</summary>
    {!!parts.length && <>
      <label htmlFor="compare-part">Parte da comparação</label>
      <select id="compare-part" value={selected} onChange={event => setSelected(+event.target.value)}>
        <option value={0}>Todas as partes</option>
        {parts.map(({ name }, i) => <option value={i + 1} key={i}>{i + 1} · {name}</option>)}
      </select>
      {part ? <Checks part={part} number={selected} jump={jump} /> :
        <p>Escolha uma parte para conferir alturas, posições e durações.</p>}
    </>}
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
  const [cursor, setCursor] = useState<Cursor>({ index: 0, bar: 0 });
  const sample = useRef<HTMLDivElement>(null);
  function jump(part: number, issue: Difference) {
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
      <p>{format}</p>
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
    {!warnings.length && !losses.length && <p>Nenhuma diferença nas verificações realizadas.</p>}
    <Comparison preview={preview} jump={jump} />
  </section>;
}
