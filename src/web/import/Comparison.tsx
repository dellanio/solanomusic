import { useMemo, useState } from "react";
import type { Counts } from "../../workers/import/diff";
import type { Difference, PartReview } from "../../workers/import/review";
import type { Preview } from "./reader.worker";

export type Location = Pick<Difference, "measure" | "staff">;
type Jump = (part: number, issue: Location) => void;
const amount = (n: number, one: string, many: string) => n.toLocaleString("pt-BR") + " " + (n === 1 ? one : many);

const fields: Record<keyof Counts, string> = {
  parts: "Partes", measures: "Compassos", voices: "Vozes", notes: "Notas", chords: "Cifras",
  lyrics: "Sílabas de letra", dynamics: "Dinâmicas", ties: "Ligaduras", grace: "Ornamentos",
  percussion: "Golpes", tabs: "Posições de TAB", rests: "Pausas visíveis",
};
const kinds: Record<Difference["kind"], string> = {
  anchors: "Âncoras", durations: "Durações", pitches: "Alturas reais em MIDI",
  directions: "Apoios das indicações", measureLengths: "Durações de compasso",
  links: "Cifras, letra, TAB, dinâmicas, ligaduras e percussão",
};

const signs: Record<NonNullable<Difference["field"]>, string> = {
  chords: fields.chords, lyrics: fields.lyrics, tabs: fields.tabs, dynamics: fields.dynamics,
  hits: "Vínculos com o mapa de percussão",
  ties: "Ligaduras de duração", tieStops: "Fins de ligadura de duração",
  slurs: "Ligaduras de expressão", slurStops: "Fins de ligadura de expressão",
};

type Bar = PartReview["measures"][number];

export function differs(item: Bar) {
  if (item.differences) return true;
  if (item.attacks) return item.attacks.source !== item.attacks.result;
  return (Object.keys(fields) as (keyof Counts)[]).some(key => item.source[key] !== item.result[key]);
}

function Checks({ part, number, bar, jump }: {
  part: PartReview; number: number; bar: Bar | undefined; jump: Jump;
}) {
  const issues = bar ? part.issues.filter(i => i.measure === bar.measure) : part.issues;
  const omitted = bar ? bar.differences - issues.length : part.omitted;
  const keys = (Object.keys(kinds) as Difference["kind"][]).filter(key => !part.attacks || part.checks[key].checked);
  return <div className="import-checks" aria-live="polite">
    <h4>{bar ? "Conferência do compasso " + bar.measure : "Conferência musical"}</h4>
    {!bar && <ul>
      {keys.map(key => {
        const { checked, changed } = part.checks[key];
        return <li key={key}>{kinds[key]} · {amount(checked, "verificação", "verificações")},{" "}
          {amount(changed, "diferença", "diferenças")}</li>;
      })}
    </ul>}
    {!!issues.length && <p>{part.attacks ? "Inícios desde o começo da faixa e durações em pulsos MIDI." :
      "Inícios e durações em frações de semibreve. O traço indica um valor ausente."}</p>}
    {issues.map((issue, i, list) => {
      const { staff, measure, voice, sourceMeasure } = issue;
      const first = list.findIndex(item => item.staff === staff && item.measure === measure) === i;
      const otherStaff = list.some(item => item.staff !== staff && item.measure === measure);
      return <div key={i} className="import-difference">
        <strong>{issue.field ? signs[issue.field] : kinds[issue.kind]} · compasso {measure}</strong>
        <p>Pauta {staff}{voice && " · voz " + voice} · origem {issue.source}
          {sourceMeasure !== undefined && sourceMeasure !== measure && " (compasso " + sourceMeasure + ")"}
          {" · cópia " + issue.result}</p>
        {first && <button type="button" className="outline" onClick={() => jump(number - 1, issue)}>
          Revisar compasso {measure} da parte {number}{otherStaff && ", pauta " + staff}
        </button>}
      </div>;
    })}
    {!!omitted && <p>Mais {amount(omitted, "diferença incluída", "diferenças incluídas")} nos totais.</p>}
  </div>;
}

export function Comparison({ preview, jump }: { preview: Preview; jump: Jump }) {
  const [selected, setSelected] = useState(0);
  const [measure, setMeasure] = useState(0);
  const { parts } = preview.report;
  const part = parts[selected - 1];
  const bar = part?.measures[measure - 1];
  const sample = bar ?? part;
  const { source, result } = sample ?? preview.report;
  const midi = preview.format === "midi";
  const attacks = sample?.attacks ?? (midi ? preview.report.attacks : undefined);
  const changes = useMemo(() => parts.flatMap((p, i) =>
    p.measures.filter(m => m.notices?.length || differs(m))
      .map(m => ({ part: i + 1, measure: m.measure, changed: differs(m) }))), [parts]);
  const next = changes.find(c => c.part > selected || (c.part === selected && c.measure > measure)) ?? changes[0];
  function review(i: number, issue: Location) {
    setSelected(i + 1);
    setMeasure(issue.measure);
    jump(i, issue);
  }
  return <details className="import-comparison">
    <summary>Comparar contagens</summary>
    {next && (next.part !== selected || next.measure !== measure) && <button type="button" className="outline" onClick={() => {
      setSelected(next.part);
      setMeasure(next.measure);
      if (changes.length === 1) requestAnimationFrame(() => document.getElementById("compare-measure")?.focus());
    }}>{next.changed ? "Próxima diferença" : "Próximo aviso"} · parte {next.part}, compasso {next.measure}</button>}
    <label htmlFor="compare-part">Parte da comparação</label>
    <select id="compare-part" value={selected} onChange={event => {
      setSelected(+event.target.value);
      setMeasure(0);
    }}>
      <option value={0}>Todas as partes</option>
      {parts.map(({ name }, i) => <option value={i + 1} key={i}>{i + 1} · {name}</option>)}
    </select>
    {part ? <>
      <label htmlFor="compare-measure">Compasso da comparação</label>
      {part.measures.length <= 512 ? (
        <select id="compare-measure" value={measure} onChange={e => setMeasure(+e.target.value)}>
          <option value={0}>Todos os compassos</option>
          {part.measures.map(item => <option key={item.measure} value={item.measure}>
            Compasso {item.measure}{differs(item) ? " · revisar" : item.notices?.length ? " · aviso" : ""}
          </option>)}
        </select>
      ) : <>
        <input id="compare-measure" type="number" min={0} max={part.measures.length} value={measure}
          onChange={e => {
            const n = +e.target.value;
            if (Number.isInteger(n) && n >= 0 && n <= part.measures.length) setMeasure(n);
          }} />
        <p>Escolha de 1 a {part.measures.length} ou use 0 para todos os compassos.</p>
      </>}
      {bar && <button type="button" className="outline" onClick={() => jump(selected - 1, {
        staff: part.issues.find(i => i.measure === bar.measure)?.staff ??
          bar.percussionMap?.find(entry => !entry.linked)?.staff ?? 1, measure,
      })}>Mostrar compasso {measure} na prévia</button>}
      {bar?.notices?.length && <div className="import-hints">
        <strong>Avisos do compasso {bar.measure}</strong>
        <ul>{bar.notices.map((warning, i) => <li key={i}>{warning}</li>)}</ul>
      </div>}
      {(!bar || !!bar.differences) && <Checks part={part} number={selected} bar={bar} jump={review} />}
    </> : <p>Escolha uma parte para conferir alturas, posições e durações.</p>}
    <table aria-label="Comparação da importação">
      <thead><tr><th scope="col">Elemento</th><th scope="col">Origem</th><th scope="col">Cópia</th></tr></thead>
      <tbody>
        {attacks && <tr className={attacks.source !== attacks.result ? "changed" : undefined}>
          <th scope="row">Ataques MIDI</th><td>{attacks.source}</td><td>{attacks.result}</td>
        </tr>}
        {(Object.keys(fields) as (keyof Counts)[]).map(key => {
          const known = !midi || (key === "percussion" && !result.ties);
          return <tr key={key} className={known && source[key] !== result[key] ? "changed" : undefined}>
            <th scope="row">{midi && key === "notes" ? "Notas escritas" : fields[key]}</th>
            <td>{known ? source[key] : "—"}</td><td>{result[key]}</td>
          </tr>;
        })}
      </tbody>
    </table>
    <p>{midi ? "O traço indica uma contagem sem equivalente direto no MIDI. Notas ligadas contam como um ataque. " +
      "A comparação usa os limites de compasso estimados na conversão." :
      "Uma contagem zero na origem não confirma uma perda. Compare com a edição anterior, se disponível."}</p>
  </details>;
}
