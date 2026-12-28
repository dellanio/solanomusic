import { useState } from "react";
import { usePreviewFocus } from "./usePreviewFocus";
import type { Project } from "../../core/archive";
import { partFor, staffs } from "../../core/model";
import { previewRegion, type Layer, type RegionAction, type RegionPreview, type RegionSelection } from "../../core/selection/region";
import { fraction, type Fraction } from "../../core/time";
import "./measures.css";

type Props = {
  p: Project; staffId: string; index: number; voice: number; start: Fraction;
  onApply: (preview: RegionPreview) => void; onCancel: () => void;
};

const filters: Record<Layer, string> = {
  notes: "Notas e pausas", text: "Texto e letra", chords: "Cifras e diagramas",
  articulations: "Articulações", dynamics: "Dinâmica",
};
const names: Record<RegionAction["kind"], string> = {
  copy: "Copiar e colar", accent: "Acentuar notas", erase: "Apagar e manter o tempo", remove: "Remover tempo",
};

function readRatio(data: FormData, key: string): Fraction {
  const match = /^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(String(data.get(key)));
  if (!match) throw new Error("Use frações de semibreve, como 0/1 para o início ou 1/4 para o segundo tempo de 4/4.");
  return fraction(Number(match[1]), Number(match[2]));
}

function readPreview(p: Project, data: FormData, kind: RegionAction["kind"]) {
  const position = (key: string) => Number(data.get(key)) - 1;
  const area: RegionSelection = {
    staffId: String(data.get("source")), staffCount: Number(data.get("staffCount")),
    voice: position("voice"), voiceCount: Number(data.get("voiceCount")),
    from: { index: position("from"), at: readRatio(data, "start") },
    to: { index: position("to"), at: readRatio(data, "end") },
  };
  const repairLinks = data.has("repair");
  if (kind === "copy") {
    return previewRegion(p, area, {
      kind, repairLinks,
      target: { index: position("index"), at: readRatio(data, "at"), staffId: String(data.get("dest")), voice: position("destVoice") },
      layers: data.getAll("layer") as Layer[], detachGroups: data.has("detach"),
      pitch: data.get("pitch") === "written" ? "written" : "sound",
    });
  }
  if (kind === "remove") return previewRegion(p, area, { kind, repairLinks, through: position("through") });
  return previewRegion(p, area, { kind, repairLinks });
}

const noteNames = ["Dó", "Dó♯", "Ré", "Ré♯", "Mi", "Fá", "Fá♯", "Sol", "Sol♯", "Lá", "Lá♯", "Si"];
const pitch = (midi: number) => noteNames[((midi % 12) + 12) % 12]! + (Math.floor(midi / 12) - 1);

function Preview({ result }: { result: RegionPreview }) {
  const ref = usePreviewFocus(result);
  const first = result.sounds[0];
  return <div className="ms-preview" tabIndex={-1} ref={ref} role="region" aria-label="Prévia da região">
    <strong>{result.summary}</strong>
    <p>Duração {result.duration.join("/")} de semibreve · {result.affected} {result.affected === 1 ? "evento" : "eventos"} no trecho alterado.</p>
    {result.replaced > 0 && <p>{result.replaced} notas ou acordes existentes serão retirados.</p>}
    {first && <>
      <p>Primeira nota no destino · escrita {pitch(first.written)} · som real {pitch(first.to)}</p>
      <details>
        <summary>Conferir alturas</summary>
        <p>{result.sounds.map((n, i) => <span key={i}>{pitch(n.from)} → {pitch(n.to)} em som real · escrita {pitch(n.written)}<br /></span>)}</p>
      </details>
    </>}
    {result.warnings.map(w => <p key={w}>{w}</p>)}
  </div>;
}

export function Region({ p, index, staffId, voice, start, onApply, onCancel }: Props) {
  const [kind, setKind] = useState<RegionAction["kind"]>("copy");
  const [preview, setPreview] = useState<{ base: Project; result: RegionPreview }>();
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const result = preview?.base === p ? preview.result : undefined;
  const bars = p.score.parts[0]!.measures;
  const initial = bars[index]!;
  const lines = staffs(p.score);
  const labels = lines.map((s, i) => {
    const part = partFor(p.score, s.id);
    const profile = p.instruments.find(item => item.id === part.instrumentId);
    return <option value={s.id} key={s.id}>{i + 1} · {profile?.name ?? "Pauta"}</option>;
  });
  function reset() {
    setPreview(undefined);
    setConfirmed(false);
    setError("");
  }
  function review(form: HTMLFormElement | null) {
    reset();
    if (!form) return;
    try {
      setPreview({ base: p, result: readPreview(p, new FormData(form), kind) });
    } catch (e) {
      setError(e instanceof Error && e.name !== "ZodError" ? e.message : "Confira as vozes, as alturas e as durações.");
    }
  }
  return <section aria-label="Operações por região" className="ms-structure">
    <div className="ms-fields" onChange={reset}>
      <div>
        <label htmlFor="region-operation">Operação</label>
        <select id="region-operation" value={kind} onChange={e => setKind(e.target.value as RegionAction["kind"])}>
          {Object.entries(names).map(([key, label]) => <option value={key} key={key}>{label}</option>)}
        </select>
      </div>
      <h3>Trecho da grade</h3>
      <div className="ms-pair">
        <div>
          <label htmlFor="region-source">Pauta inicial</label>
          <select id="region-source" name="source" defaultValue={staffId}>{labels}</select>
        </div>
        <label>Quantidade de pautas<input type="number" min={1} max={lines.length} name="staffCount" defaultValue="1" /></label>
        <label>Voz inicial<input type="number" min={1} name="voice" defaultValue={voice + 1} /></label>
        <label>Quantidade de vozes<input type="number" min={1} name="voiceCount" defaultValue="1" /></label>
      </div>
      {bars.some(m => m.startNumber !== undefined) && <p>Informe as posições na grade a partir de 1.
        A prévia também mostra a numeração impressa.</p>}
      <p>Use frações de semibreve. Em 4/4, o segundo tempo vai de 1/4 até 1/2. O fim marca o primeiro instante fora da seleção.</p>
      <div className="ms-pair">
        <label>Compasso inicial<input type="number" min={1} max={bars.length} name="from" defaultValue={index + 1} /></label>
        <label>Início no compasso<input name="start" defaultValue={start.join("/")} /></label>
        <label>Compasso final<input type="number" min={1} max={bars.length} name="to" defaultValue={index + 1} /></label>
        <label>Fim no compasso<input name="end" defaultValue={(initial.pickup ?? initial.meter).join("/")} /></label>
      </div>
      {kind === "copy" && <>
        <h3>Destino da cópia</h3>
        <div className="ms-pair">
          <div>
            <label htmlFor="region-target">Pauta de destino</label>
            <select id="region-target" name="dest" defaultValue={staffId}>{labels}</select>
          </div>
          <label>Voz de destino<input type="number" min={1} name="destVoice" defaultValue={voice + 1} /></label>
          <label>Compasso de destino<input type="number" min={1} max={bars.length} name="index" defaultValue={Math.min(index + 2, bars.length)} /></label>
          <label>Entrada no destino<input name="at" defaultValue="0/1" /></label>
        </div>
        <div>
          <label htmlFor="region-pitch">Alturas ao colar</label>
          <select id="region-pitch" name="pitch" defaultValue="sound">
            <option value="sound">Manter o som real</option>
            <option value="written">Manter a escrita</option>
          </select>
        </div>
        <details>
          <summary style={{ minHeight: 44, cursor: "pointer" }}>Filtros da cópia</summary>
          {Object.entries(filters).map(([key, label]) => <label className="ms-confirm" key={key}>
            <input type="checkbox" name="layer" value={key} defaultChecked />{label}
          </label>)}
          <p>Sem notas e pausas, o destino precisa oferecer apoio no mesmo instante.</p>
        </details>
        <label className="ms-confirm"><input type="checkbox" name="detach" />
          Em recortes de quiáltera, copiar as durações sem o agrupamento incompleto.
        </label>
      </>}
      {kind === "remove" && <>
        <label>Deslocar até o compasso<input type="number" name="through" min={1} max={bars.length} defaultValue={index + 1} /></label>
        <p>As vozes indicadas avançam para preencher o intervalo. O fim do trecho recebe pausas.</p>
      </>}
      {kind !== "accent" && <label className="ms-confirm"><input type="checkbox" name="repair" />
        Reparar ligaduras interrompidas, retirando as pontas que ficariam sem par.
      </label>}
    </div>
    {error && <p role="alert">{error}</p>}
    {result && <Preview result={result} />}
    {result?.requiresConfirmation && <label className="ms-confirm">
      <input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />
      Confirmo a alteração dos eventos indicados na prévia.
    </label>}
    <div className="modal-actions">
      <button type="button" onClick={onCancel}>Cancelar</button>
      {result ? <button type="button" className="primary" disabled={result.requiresConfirmation && !confirmed}
        onClick={() => onApply(result)}>Aplicar à região</button> :
        <button type="button" className="primary" onClick={e => review(e.currentTarget.form)}>Ver prévia</button>}
    </div>
  </section>;
}
