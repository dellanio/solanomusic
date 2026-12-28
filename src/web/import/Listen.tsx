import { useLayoutEffect, useRef, useState } from "react";
import { Play, Square } from "lucide-react";
import type { Project } from "../../core/archive";
import type { Part } from "../../core/model";
import { play, type Player } from "../playback";

/** Uma visita ao compasso da parte. O motor do editor resolve o andamento
 * herdado e os sons reais. A chave do componente muda ao trocar de pauta
 * ou compasso e o cancelamento também fecha o contexto de áudio. */
export function Listen({ project, part, bar }: { project: Project; part: Part; bar: number }) {
  const session = useRef<Player | null>(null);
  const [playing, setPlaying] = useState(false);
  const [issue, setIssue] = useState("");
  useLayoutEffect(() => () => { session.current?.(); }, []);
  const lines = [part, ...(part.staves ?? [])];
  const count = lines.reduce((total, line) => {
    for (const voice of line.measures[bar]!.voices) {
      for (const e of voice.events) if (e.kind === "note") total += 1 + (e.extra?.length ?? 0) + (e.grace?.length ?? 0);
    }
    return total;
  }, 0);
  const light = count > 512;
  function toggle() {
    if (session.current) {
      session.current();
      return;
    }
    setIssue("");
    try {
      session.current = play(project, 0.8, id => {
        if (id === null) {
          session.current = null;
          setPlaying(false);
        }
      }, bar, { parts: [part.id], endMeasure: bar, linear: true, light, onIssue: setIssue });
      setPlaying(true);
    } catch {
      setIssue("Não foi possível ouvir este trecho. Confira a saída de áudio e os sinais deste compasso.");
    }
  }
  return <div className="import-listen">
    <button type="button" onClick={toggle} disabled={!count} className="outline">
      {playing ? <Square size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}
      {playing ? "Parar prévia" : "Ouvir compasso"}
    </button>
    <span role="status">{issue || (!count ? "Este compasso só tem pausas." : light ?
      "Prévia leve com até 24 sons simultâneos nesta parte." :
      lines.length > 1 ? "Som real de todas as pautas da parte." : "Som real desta parte.")}</span>
  </div>;
}
