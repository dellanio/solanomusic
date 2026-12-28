import { useMemo } from "react";
import type { Project } from "../../core/archive";
import type { Instrument } from "../../core/instruments/profile";
import { displayPitch } from "../../core/pitch";
import { previewInstrumentChange, type KeepPitch } from "./formation";

type Props={p:Project;id:string;current:Instrument;next:Instrument;keep:KeepPitch};
const clefs={treble:"Sol",alto:"Dó na terceira",tenor:"Dó na quarta",bass:"Fá",percussion:"Percussão"};

export function ChangePreview({p,id,current,next,keep}:Props) {
  const result=useMemo(()=>{
    try { return {report:previewInstrumentChange(p,id,next,keep)}; }
    catch (e) { return {issue:e instanceof Error && e.name!=="ZodError" ? e.message : "Confira o instrumento."}; }
  },[p,id,next,keep]);
  const r=result.report;
  return <section className="channel" role="region" aria-label="Prévia da troca" style={{overflowWrap:"anywhere"}}>
    <strong>{current.name} → {next.name}</strong>
    {result.issue && <p role="alert">{result.issue}</p>}
    {r && <>
      <p className="helper">Clave de {clefs[next.clef??"treble"]} · {next.grand ? "Pauta dupla" : "Uma pauta"}.</p>
      {r.sample && <>
        <p>Som real · {displayPitch(r.sample.before,current,"concert")} → {displayPitch(r.sample.after,next,"concert")}</p>
        <p>Escrita · {displayPitch(r.sample.before,current,"written")} → {displayPitch(r.sample.after,next,"written")}</p>
      </>}
      {r.semitones!==0 && <p>O som muda {r.semitones>0 ? "+" : ""}{r.semitones} semitons para manter a escrita.
        {" "}Armaduras ajustadas · {r.keys}.</p>}
      {r.sampleChord && <p>Cifras ajustadas · {r.chords}. {r.sampleChord.before} → {r.sampleChord.after}</p>}
      {r.reviews>0 && <p>Confira cifras ou diagramas em {r.reviews} {r.reviews===1 ? "nota" : "notas"}. O texto livre é preservado.</p>}
      {r.linkedPlayers+r.ties>0 && <p>Vínculos preservados · músicos {r.linkedPlayers} · ligaduras {r.ties}.</p>}
      {r.firstRange && <p>
        {r.warning>0 && <>Fora da extensão sugerida, dentro da absoluta · {r.warning}. </>}
        {r.outside>0 && <>Fora da extensão absoluta · {r.outside}. </>}
        Confira {displayPitch(r.firstRange.pitch,next,"concert")} no compasso {r.firstRange.measure}.</p>}
      {r.tabs>0 && <p>Posições disponíveis na nova TAB · {r.tabs}.</p>}
      {r.firstMissing && <p>Alturas sem posição na TAB · {r.missingTabs}. Confira
        {" "}{displayPitch(r.firstMissing.pitch,next,"concert")} no compasso {r.firstMissing.measure}.</p>}
      {r.removedTabs>0 && <p>O novo instrumento não usa TAB. A troca remove {r.removedTabs===1 ?
        "uma posição" : r.removedTabs+" posições"} da digitação.</p>}
      {r.requiresConfirmation && <label className="flag">
        <input type="checkbox" required name="confirmChange" style={{flexShrink:0}}/>
        Confirmo a troca{r.semitones ? " e a mudança do som" : ""}{r.removedTabs ? " e a retirada da TAB" :
          r.missingTabs ? " com posições em branco na TAB" : ""}.
      </label>}
    </>}
  </section>;
}
