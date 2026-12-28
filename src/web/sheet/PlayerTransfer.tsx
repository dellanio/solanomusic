import { useEffect, useLayoutEffect, useRef, useState } from "react";
import type { Project } from "../../core/archive";
import { copyExercise } from "../../core/exercises";
import { playerPlans } from "../../core/instruments/players";

type Origin = {id:string; spans:string[]};

/** A numeração segue a primeira ocorrência no trecho. Os rótulos privados
 * da obra externa não entram na interface nem na cópia de destino. */
export function transferOrigins(source:Project|undefined, first:number, last:number) {
  if (!source?.score.players?.length || !Number.isInteger(first) || !Number.isInteger(last) ||
      first<0 || first>last || last>=source.score.parts[0]!.measures.length) return [];
  const origins=new Map<string,Origin>();
  for (let i=first;i<=last;i++) {
    for (const [partIndex,part] of source.score.parts.entries()) {
      for (const {playerId,from,to} of part.measures[i]!.players ?? []) {
        const origin:Origin=origins.get(playerId)??{id:playerId,spans:[]};
        origin.spans.push("Parte "+(partIndex+1)+" · compasso "+(i+1)+" de "+from.join("/")+" a "+to.join("/"));
        origins.set(playerId,origin);
      }
    }
  }
  return [...origins.values()];
}

type Props={
  p:Project; source:Project; first:number; last:number; title:string;
  origins:Origin[]; add:(prepared:Project)=>void;
};
type Review={base:Project;title:string} & (
  {error:string} | {project:Project; labels:string[]; immediate:number}
);

export function PlayerTransfer({p,source,first,last,title,origins,add}:Props) {
  const people=p.score.players??[];
  const [choices,setChoices]=useState(new Map<string,string>());
  const [review,setReview]=useState<Review>();
  const [confirmed,setConfirmed]=useState(false);
  const focus=useRef<HTMLDivElement>(null);
  const ready=review?.base===p && review.title===title ? review : undefined;
  const result=ready && "project" in ready ? ready : undefined;
  const complete=origins.every(origin=>people.some(player=>player.id===choices.get(origin.id)));

  function reset() {
    setReview(undefined);
    setConfirmed(false);
  }
  useEffect(reset,[p,source,title]);
  useLayoutEffect(()=>{
    if (!ready) return;
    focus.current?.focus({preventScroll:true});
    focus.current?.scrollIntoView({block:"center"});
  },[ready]);

  function simulate() {
    reset();
    try {
      const project=structuredClone(p);
      const start=project.score.parts[0]!.measures.length;
      copyExercise(project,source,first,last,title,choices);
      const labels=origins.map((origin,i)=>{
        const local=people.find(person=>person.id===choices.get(origin.id))!;
        return "Origem "+(i+1)+" → "+local.name;
      });
      const immediate=playerPlans(project).flatMap(plan=>plan.cues)
        .filter(cue=>cue.index>=start && cue.gap?.[0]===0).length;
      setReview({base:p,title,project,labels,immediate});
    } catch (e) {
      const error=e instanceof Error && e.name!=="ZodError" ? e.message :
        "Confira a formação, o intervalo e os vínculos antes de copiar.";
      setReview({base:p,title,error});
    }
  }

  return <section aria-label="Associação de músicos">
    <p><strong>Músicos do trecho</strong></p>
    {!people.length ? <p role="status">Cadastre os músicos desta folha em Músicos e trocas antes de copiar.</p> : <>
      <p>Escolha quem tocará cada trecho. As identificações da outra obra ficam reservadas.</p>
      {origins.map((origin,i)=><div key={origin.id}>
        <label htmlFor={"transfer-"+i}>Destino da origem {i+1}</label>
        <select id={"transfer-"+i} value={choices.get(origin.id)??""} aria-describedby={"transfer-span-"+i}
          onChange={e=>{
            reset();
            setChoices(new Map(choices).set(origin.id,e.target.value));
          }}>
          <option value="">Escolher músico local</option>
          {people.map(person=><option key={person.id} value={person.id}>{person.name}</option>)}
        </select>
        <p id={"transfer-span-"+i}>{origin.spans[0]}</p>
        {origin.spans.length>1 && <details>
          <summary>Outros intervalos da origem {i+1}</summary>
          <p>{origin.spans.slice(1).join(" · ")}</p>
        </details>}
      </div>)}
      <button type="button" className="outline" disabled={!complete} onClick={simulate}>Simular cópia</button>
    </>}
    {ready && <div ref={focus} role="region" aria-label="Prévia da cópia" tabIndex={-1}
      className="exercise-status" style={{marginTop:12,outlineColor:"var(--accent)"}}>
      {"error" in ready ? <span role="alert">{ready.error}</span> : <>
        <strong>Prévia da cópia</strong>
        <p>{ready.labels.join(" · ")}.</p>
        <p>Do compasso {first+1} ao {last+1} da origem. A cópia começa no compasso {p.score.parts[0]!.measures.length+1} desta folha.</p>
        {ready.immediate>0 && <p>Confira as trocas de instrumento sem pausa no trecho.</p>}
      </>}
    </div>}
    {result && <label style={{display:"flex",alignItems:"center",gap:10,minHeight:44}}>
      <input type="checkbox" checked={confirmed} onChange={e=>setConfirmed(e.target.checked)}
        style={{width:24,height:24,minHeight:24,margin:0,flex:"none"}}/>
      Confirmo a associação com os músicos desta folha.
    </label>}
    <button type="button" className="primary" disabled={!result || !confirmed}
      onClick={()=>{if (result && confirmed) add(result.project);}}>Adicionar como exercício</button>
  </section>;
}
