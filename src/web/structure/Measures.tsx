import { useEffect, useRef, useState } from "react";
import type { Project } from "../../core/archive";
import { measureNumber, previewMeasures, type MeasureAction, type MeasurePreview } from "../../core/measures";
import type { Measure } from "../../core/model";
import type { Fraction } from "../../core/time";
import "./measures.css";

type Props = {
  p: Project;
  index: number;
  staffId: string;
  onApply: (plan: MeasurePreview) => void;
  onCancel: () => void;
};

const options = {
  before: "Inserir antes", after: "Inserir depois", duplicate: "Duplicar", move: "Mover",
  split: "Dividir", join: "Unir ao seguinte", delete: "Excluir", signature: "Fórmula, pulsação e sinais",
  renumber: "Renumerar a partir daqui", pickup: "Anacruse",
};
type Operation = keyof typeof options;
const clefs = { treble: "Sol", bass: "Fá", alto: "Dó na terceira linha", tenor: "Dó na quarta linha", percussion: "Percussão" };
const major = "Cb Gb Db Ab Eb Bb F C G D A E B F# C#".split(" ");
const minor = "Abm Ebm Bbm Fm Cm Gm Dm Am Em Bm F#m C#m G#m D#m A#m".split(" ");

function ratio(value: string): Fraction {
  const pair = /^(\d+)\s*\/\s*(\d+)$/.exec(value);
  if (!pair || !Number(pair[1]) || !Number(pair[2])) throw new Error("Informe uma fração positiva, como 3/8.");
  return [Number(pair[1]), Number(pair[2])];
}

function readAction(operation: Operation, data: FormData): MeasureAction {
  const field = (name: string) => String(data.get(name) ?? "").trim();
  switch (operation) {
    case "before":
    case "after": return { kind: "insert", side: operation, count: Number(field("amount")) };
    case "move": return { kind: "move", to: Number(field("target")) - 1 };
    case "split": return { kind: "split", at: ratio(field("duration")) };
    case "renumber": return { kind: "renumber", number: field("reference") ? Number(field("reference")) : null };
    case "pickup": {
      const method = field("method");
      if (method !== "insert" && method !== "convert" && method !== "carry") throw new Error("Escolha o destino.");
      return { kind: "pickup", mode: method, length: ratio(field("duration")) };
    }
    case "signature": {
      const action: Extract<MeasureAction, { kind: "signature" }> = { kind: "signature" };
      if (field("meter")) action.meter = ratio(field("meter"));
      const groups = field("groups");
      if (groups) action.groups = groups === "-" ? null : groups.split("+").map(Number);
      const clef = field("clef");
      if (clef) action.clef = clef === "-" ? null : clef as NonNullable<Measure["clef"]>;
      const key = field("key");
      if (key) action.key = key === "-" ? null : key;
      const bpm = field("bpm");
      if (bpm) action.bpm = bpm === "-" ? null : Number(bpm);
      if (Object.keys(action).length === 1) throw new Error("Escolha ao menos uma indicação para a coluna.");
      return action;
    }
    default: return { kind: operation };
  }
}

function SignatureFields({ bar }: { bar: Measure }) {
  return <>
    <p>Fórmula, grupos, tom real e andamento valem para toda a coluna. A clave muda apenas nesta pauta.</p>
    <div className="ms-pair">
      <label>Fórmula impressa<input name="meter" placeholder={bar.meter.join("/")} /></label>
      <label>Grupos de pulsação<input name="groups" placeholder={bar.groups?.join("+") ?? "3+2"} /></label>
    </div>
    <label>Armadura em som real
      <select name="key">
        <option value="">Manter</option>
        <option value="-">Herdar a anterior</option>
        <optgroup label="Maior">{major.map(k => <option key={k}>{k}</option>)}</optgroup>
        <optgroup label="Menor">{minor.map(k => <option key={k}>{k}</option>)}</optgroup>
      </select>
    </label>
    <div className="ms-pair">
      <label>Clave desta pauta
        <select name="clef">
          <option value="">Manter</option>
          <option value="-">Herdar a anterior</option>
          {Object.entries(clefs).map(([key, value]) => <option key={key} value={key}>{value}</option>)}
        </select>
      </label>
      <label>Andamento em bpm<input name="bpm" placeholder={bar.bpm?.toString() ?? "20 a 320"} /></label>
    </div>
    <p>Use um traço para retirar os grupos ou o andamento local. Ao mudar a fórmula, informe os novos grupos se desejar.</p>
  </>;
}

function Preview({ plan }: { plan: MeasurePreview }) {
  const ref = useRef<HTMLDivElement>(null);
  const bars = plan.project.score.parts[0]!.measures;
  const active = bars[plan.index]!;
  let n = 0;
  const numbers = bars.map(m => n = m.startNumber ?? n + 1);
  useEffect(() => { ref.current?.focus(); }, [plan]);
  return <div className="ms-preview" role="region" aria-label="Prévia da alteração" ref={ref} tabIndex={-1}>
    <strong>{plan.summary}</strong>
    <p>Compasso {numbers[plan.index]} · fórmula {active.meter.join("/")} · capacidade {(active.pickup ?? active.meter).join("/")}</p>
    {plan.warnings.map(message => <p key={message}>{message}</p>)}
    <details>
      <summary>Ordem de execução</summary>
      <p>{plan.route.map(i => numbers[i]).join(" → ")}</p>
    </details>
  </div>;
}

export function Measures({ p, index, staffId, onApply, onCancel }: Props) {
  const [operation, setOperation] = useState<Operation>("after");
  const [position, setPosition] = useState(String(index + 1));
  const [ready, setReady] = useState<{ base: Project; plan: MeasurePreview }>();
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const plan = ready?.base === p ? ready.plan : undefined;
  const bars = p.score.parts[0]!.measures;
  const column = operation === "pickup" ? 0 : Number(position) - 1;
  const bar = bars[column];
  function reset() {
    setReady(undefined);
    setConfirmed(false);
    setError("");
  }
  function preview(form: HTMLFormElement | null) {
    reset();
    try {
      if (!form || !bar) throw new Error("Escolha uma posição válida na grade.");
      const action = readAction(operation, new FormData(form));
      setReady({ base: p, plan: previewMeasures(p, column, action, staffId) });
    } catch (e) {
      setError(e instanceof Error && e.name !== "ZodError" ? e.message : "Revise a fórmula e as indicações do compasso.");
    }
  }
  return <section className="ms-structure" aria-label="Editar compassos">
    <div className="ms-fields" onChange={reset}>
      <div>
        <label htmlFor="ms-operation">Operação</label>
        <select id="ms-operation" value={operation} onChange={e => setOperation(e.target.value as Operation)}>
          {Object.entries(options).map(([key, label]) => <option key={key} value={key}>{label}</option>)}
        </select>
      </div>
      {operation !== "pickup" && <label>Posição na grade
        <input type="number" min={1} max={bars.length} value={position} onChange={e => setPosition(e.target.value)} />
      </label>}
      {bar && <p>Compasso {measureNumber(bars, column)} · fórmula {bar.meter.join("/")} · capacidade {(bar.pickup ?? bar.meter).join("/")}</p>}
      <div key={operation} className="ms-fields">
        {(operation === "before" || operation === "after") && <label>Quantidade de compassos
          <input name="amount" type="number" min={1} defaultValue="1" />
        </label>}
        {operation === "move" && <label>Posição final na grade
          <input name="target" type="number" min={1} max={bars.length} defaultValue={Math.min(index + 2, bars.length)} />
        </label>}
        {operation === "split" && <>
          <label>Duração da primeira parte<input name="duration" defaultValue="1/2" /></label>
          <p>Use uma fração de semibreve. Uma nota atravessada pela divisão continua ligada à seguinte.</p>
        </>}
        {operation === "join" && <p>A união soma as durações desta coluna e da próxima em cada voz.</p>}
        {operation === "signature" && bar && <SignatureFields bar={bar} />}
        {operation === "renumber" && <>
          <label>Novo número de referência<input name="reference" type="number" min={0} max={999999} /></label>
          <p>Deixe em branco para retirar a referência. As posições internas permanecem iguais.</p>
        </>}
        {operation === "pickup" && <>
          <label>Preparar o início da obra
            <select name="method" defaultValue={bars[0]!.pickup ? "convert" : "insert"}>
              <option value="insert">Acrescentar antes da obra</option>
              <option value="convert">Converter o primeiro compasso</option>
              <option value="carry">Mover o excesso para um novo compasso</option>
            </select>
          </label>
          <label>Capacidade da anacruse<input name="duration" defaultValue={bars[0]!.pickup?.join("/") ?? "1/16"} /></label>
          <p>A fórmula impressa e a duração do último compasso serão mantidas.</p>
        </>}
      </div>
    </div>
    {error && <p role="alert">{error}</p>}
    {plan && <Preview plan={plan} />}
    {plan?.requiresConfirmation && <label className="ms-confirm">
      <input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
      Confirmo a exclusão nesta posição em todas as pautas.
    </label>}
    <div className="modal-actions">
      <button type="button" onClick={onCancel}>Cancelar</button>
      {plan ? <button type="button" className="primary" disabled={plan.requiresConfirmation && !confirmed}
        onClick={() => onApply(plan)}>Aplicar alteração</button> :
        <button type="button" className="primary" onClick={e => preview(e.currentTarget.form)}>Ver prévia</button>}
    </div>
  </section>;
}
