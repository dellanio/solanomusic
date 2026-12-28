import { useState } from "react";
import type { Project } from "../../core/archive";
import { previewPlayer, type PlayerInput, type PlayerPreview } from "../../core/instruments/players";
import { length } from "../../core/selection/interval";
import { fraction } from "../../core/time";
import { usePreviewFocus } from "../structure/usePreviewFocus";
import "../structure/measures.css";

type Props = {
  p:Project; partId:string; index:number;
  onApply:(preview:PlayerPreview)=>void; onCancel:()=>void;
};
type Review = {base:Project} & (
  {input:PlayerInput; result:PlayerPreview} | {error:string}
);

function offset(value: string) {
  const match=/^\s*(\d+)\s*\/\s*(\d+)\s*$/.exec(value);
  if (!match) throw new Error("Use uma fração de semibreve, como 0/1 ou 1/4.");
  return fraction(Number(match[1]),Number(match[2]));
}

function instrument(p:Project, partId:string) {
  const part=p.score.parts.find(item=>item.id===partId)!;
  return p.instruments.find(profile=>profile.id===part.instrumentId)!.name;
}

function Summary({review}: {review:Review}) {
  const focus=usePreviewFocus(review);
  return <div ref={focus} role="region" aria-label="Prévia do músico" tabIndex={-1}
    className="ms-preview" style={{overflowWrap:"anywhere"}}>
    {"error" in review ? <>
      <strong>Revise a distribuição</strong>
      <p>{review.error}</p>
    </> : <Schedule input={review.input} result={review.result} />}
  </div>;
}

function Schedule({input,result}: {input:PlayerInput; result:PlayerPreview}) {
  const {project,plan}=result;
  const {from,to}=input;
  const limit=4;
  const cue=(i:number)=>{
    const item=plan.cues[i]!;
    return <p key={i}>
      Compasso {item.index+1} em {item.at.join("/")} · {item.label}
      {item.gap && (item.gap[0] ? " · pausa de "+item.gap.join("/")+" de semibreve" : " · sem pausa")}.
    </p>;
  };
  return <>
    <strong>{plan.player.name} · {instrument(project,input.partId)}</strong>
    <p>{input.release ? "Liberar" : "Vincular"} a parte {project.score.parts.findIndex(part=>part.id===input.partId)+1} do
      compasso {from.index+1} em {from.at.join("/")} até o compasso {to.index+1} em {to.at.join("/")}, com fim exclusivo.</p>
    {plan.warnings.length>0 && <strong>Confira as trocas sem pausa antes de aplicar.</strong>}
    {!plan.cues.length && <p>Nenhuma entrada sonora para este músico após a alteração.</p>}
    {plan.cues.slice(0,limit).map((_,i)=>cue(i))}
    {plan.cues.length>limit && <details>
      <summary>Mais entradas ({plan.cues.length-limit})</summary>
      {plan.cues.slice(limit).map((_,i)=>cue(i+limit))}
    </details>}
    <p>A leitura segue a ordem escrita, sem repetir trechos. A execução e as alturas permanecem iguais.</p>
  </>;
}

export function PlayerAssignments({p,partId,index,onApply,onCancel}:Props) {
  const players=p.score.players??[];
  const [selected,setSelected]=useState(players[0]?.id??"");
  const [review,setReview]=useState<Review>();
  const [confirmed,setConfirmed]=useState(false);
  const ready=review?.base===p ? review : undefined;
  const result=ready && "result" in ready ? ready.result : undefined;
  const count=p.score.parts[0]!.measures.length;
  function reset() {
    setReview(undefined);
    setConfirmed(false);
  }
  function preview(form:HTMLFormElement|null) {
    reset();
    if (!form) return;
    try {
      const data=new FormData(form);
      const field=(key:string)=>String(data.get(key)??"").trim();
      const part=p.score.parts.find(item=>item.id===field("assignedPart"));
      const first=Number(field("first"))-1, last=Number(field("last"))-1;
      if (!part || !part.measures[first] || !part.measures[last])
        throw new Error("Confira a parte e os números dos compassos.");
      const person=players.find(player=>player.id===selected);
      const name=field("label");
      if (!person && (!name || name.length>80)) throw new Error("Informe uma identificação de até 80 caracteres.");
      const input:PlayerInput={
        partId:part.id,player:person??{id:crypto.randomUUID(),name},
        from:{index:first,at:offset(field("start"))},
        to:{index:last,at:field("end") ? offset(field("end")) : length(part.measures[last]!)},
        release:field("binding")==="release",
      };
      setReview({base:p,input,result:previewPlayer(p,input)});
    } catch (e) {
      setReview({base:p,error:e instanceof Error && e.name!=="ZodError" ? e.message :
        "Confira a identificação, a parte e o intervalo."});
    }
  }

  return <section className="ms-structure" aria-label="Distribuição de partes">
    <div className="ms-fields" onChange={reset}>
      <p>Um músico pode alternar instrumentos quando as notas permitem a troca. O vínculo vale para todas as pautas e vozes da parte.</p>
      <div>
        <label htmlFor="assigned-player">Músico</label>
        <select id="assigned-player" value={selected} onChange={e=>setSelected(e.target.value)}>
          <option value="">Novo músico</option>
          {players.map(player=><option key={player.id} value={player.id}>{player.name}</option>)}
        </select>
      </div>
      {selected ? <div>
        <label htmlFor="player-operation">Operação</label>
        <select id="player-operation" name="binding" key={selected}>
          <option value="link">Vincular ao intervalo</option>
          <option value="release">Liberar o intervalo</option>
        </select>
      </div> : <div>
        <label htmlFor="player-label">Identificação</label>
        <input name="label" id="player-label" placeholder="Ex. Madeiras 1" maxLength={80} autoComplete="off" />
        <p>Use uma função ou apelido. A identificação ficará salva na obra e poderá aparecer nas partes.</p>
      </div>}
      <div>
        <label htmlFor="assigned-part">Parte</label>
        <select id="assigned-part" name="assignedPart" defaultValue={partId}>
          {p.score.parts.map((part,i)=><option key={part.id} value={part.id}>
            {i+1} · {instrument(p,part.id)}
          </option>)}
        </select>
      </div>
      <div className="ms-pair">
        <label>Primeiro compasso<input name="first" type="number" min={1} max={count} defaultValue={index+1} /></label>
        <label>Último compasso<input name="last" type="number" min={1} max={count} defaultValue={count} /></label>
        <label>Início no compasso<input name="start" defaultValue="0/1" /></label>
        <label>Fim no compasso<input name="end" placeholder="Até o fim" /></label>
      </div>
      <p>Use frações de semibreve. Em 4/4, o segundo tempo começa em 1/4. Deixe o fim em branco para incluir o último compasso inteiro.</p>
    </div>
    {ready && <Summary review={ready} />}
    {result && <label className="ms-confirm">
      <input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} />
      Confirmo os vínculos deste músico.
    </label>}
    <div className="modal-actions">
      <button type="button" onClick={onCancel}>Cancelar</button>
      {result ? <button type="button" className="primary" disabled={!confirmed}
        onClick={()=>onApply(result)}>Aplicar vínculos</button> :
        <button type="button" className="primary" onClick={e=>preview(e.currentTarget.form)}>Ver prévia</button>}
    </div>
  </section>;
}
