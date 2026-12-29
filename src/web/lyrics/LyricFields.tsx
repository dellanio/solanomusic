import { useId, useMemo, useState } from "react";
import { staffs, type MusicEvent, type Score } from "../../core/model";
import { addLyrics, previewLyrics, verseText, type LyricPlan } from "../../core/lyrics";

type Props = { score: Score; voiceId: string; event: MusicEvent; breaks?:readonly string[] };
type Draft = { value:string; language:string };

export function applyLyrics(score:Score, voiceId:string, eventId:string, data:FormData, breaks?:readonly string[]):Score {
  const selected=Number(data.get("verse"));
  let result=score;
  // Uma única ação no histórico. Cada distribuição cria cópias imutáveis.
  // Se uma estrofe falhar, nenhuma cópia intermediária volta para o editor.
  function apply(verse:number,field:string,lang:string) {
    const language=data.get(lang);
    try {
      result=addLyrics(result,voiceId,eventId,verse,String(data.get(field) ?? ""),
        language===null ? undefined : String(language),breaks);
    } catch (error) {
      const cause=error instanceof Error ? error.message : "Confira o texto.";
      throw new Error("Estrofe "+verse+". "+cause);
    }
  }
  apply(selected,"value","language");
  for (let verse=1;verse<=16;verse++) {
    if (verse!==selected && data.has("verseValue-"+verse)) {
      apply(verse,"verseValue-"+verse,"verseLanguage-"+verse);
    }
  }
  return result;
}

function preview({score,voiceId,event,breaks}:Props, verse:number, text:string):LyricPlan|string {
  if (event.kind!=="note") return "Selecione uma nota para iniciar a estrofe.";
  if (!text.trim()) return "Ao digitar ou colar, confira aqui as sílabas e as notas de destino.";
  try {
    return previewLyrics(score,voiceId,event.id,verse,text,breaks);
  } catch (error) {
    return error instanceof Error ? error.message : "Confira a letra.";
  }
}

function Distribution({plan,page,setPage}:{
  plan:LyricPlan|string; page:number; setPage:(page:number)=>void;
}) {
  if (typeof plan==="string") return <p aria-live="polite">{plan}</p>;
  const {anchors,overflow,available}=plan;
  const pageSize=8;
  const pages=Math.ceil(anchors.length/pageSize);
  const start=page*pageSize;
  const extra=overflow.length>0;
  return <section aria-label="Distribuição por nota" style={{minWidth:0,overflowWrap:"anywhere"}}>
    <div aria-live="polite" aria-atomic="true">
      <strong>{anchors.length} de {available} {available===1 ? "ataque disponível" : "ataques disponíveis"}</strong>
      {extra && <p style={{color:"#9b3520",marginTop:4}}>
        {overflow.length} {overflow.length===1 ? "sílaba excedente" : "sílabas excedentes"} · {overflow.slice(0,8).join(" ")}
        {overflow.length>8 ? "…" : ""}. Ajuste a letra ou acrescente notas antes de confirmar.
      </p>}
    </div>
    {anchors.length>0 && <dl>
      {anchors.slice(start,start+pageSize).map(a=>
        <div key={a.eventId}>
          <dt>Comp. {a.measure} · nota {a.attack}</dt>
          <dd>
            {a.previous && a.previous!==a.syllable && <><del>{a.previous}</del> → </>}
            <strong>{a.melisma ? "Prolongar" : a.syllable}</strong>
          </dd>
        </div>)}
    </dl>}
    {pages>1 && <div className="row-controls">
      <button type="button" disabled={!page} onClick={()=>setPage(page-1)}>Anterior</button>
      <span>{page+1} de {pages}</span>
      <button type="button" disabled={page+1===pages} onClick={()=>setPage(page+1)}>Próxima</button>
    </div>}
  </section>;
}

export function LyricFields(props:Props) {
  const {score,voiceId,event}=props;
  const [number,setNumber]=useState("1");
  const [drafts,setDrafts]=useState<Record<number,Draft>>({});
  const verse=Number(number);
  const id=useId();
  const [page,setPage]=useState(0);
  const voice=useMemo(()=>staffs(score).flatMap(s=>s.measures).find(m=>m.voices.some(v=>v.id===voiceId))
    ?.voices.find(v=>v.id===voiceId),[score,voiceId]);
  const original=(n:number)=>({
    value:verseText(event,n), language:voice?.lyricLanguages?.[n-1] ?? "",
  });
  const draft=drafts[verse] ?? original(verse);
  const pending=Object.keys(drafts).map(Number).filter(n=>{
    const before=original(n);
    return n>=1 && n<=16 && Number.isInteger(n) && n!==verse &&
      (before.language!==drafts[n]!.language || before.value!==drafts[n]!.value);
  });
  function patch(change:Partial<Draft>) {
    if (change.value!==undefined) setPage(0);
    setDrafts(current=>({...current,[verse]:{...draft,...change}}));
  }
  return <>
    <div style={{display:"grid",gridTemplateColumns:"minmax(76px,1fr) minmax(0,2fr)",gap:12,minWidth:0}}>
      <label>Estrofe
        <input type="number" name="verse" min={1} max={16} required value={number}
          onChange={e=>{setNumber(e.target.value);setPage(0);}}/>
      </label>
      <label>Idioma da estrofe
        <input name="language" list={id+"-idiomas"} value={draft.language} maxLength={35}
          placeholder="pt-BR" autoComplete="off" onChange={e=>patch({language:e.target.value})}/>
      </label>
      <datalist id={id+"-idiomas"}>
        <option value="pt-BR">Português do Brasil</option><option value="pt-PT">Português de Portugal</option>
        <option value="es">Espanhol</option><option value="it">Italiano</option>
        <option value="en">Inglês</option><option value="la">Latim</option>
      </datalist>
    </div>
    <label>Letra
      <textarea name="value" required rows={2} value={draft.value} aria-describedby={id}
        placeholder="Separe as sílabas com hífen" onChange={e=>patch({value:e.target.value})}/>
    </label>
    <p id={id} style={{fontSize:14}}>
      Use espaço entre palavras, hífen entre sílabas, ~ para elisão e _ para prolongar.
      A letra pula pausas e continuações ligadas.
      {(props.breaks?.length??0)>1 && " Cada estrofe termina no exercício atual."}
    </p>
    <Distribution page={page} setPage={setPage} plan={preview(props,verse,draft.value)}/>
    {pending.length>0 && <p style={{fontSize:14}} aria-live="polite">
      A confirmação também grava {pending.length===1 ? "a estrofe" : "as estrofes"} {pending.join(", ")}.
      {pending.map(n=><span key={n} hidden>
        <input type="hidden" name={"verseValue-"+n} value={drafts[n]!.value}/>
        <input type="hidden" name={"verseLanguage-"+n} value={drafts[n]!.language}/>
      </span>)}
    </p>}
    {drafts[verse] && <button type="button" onClick={()=>{
      setDrafts(previous=>{
        const copy={...previous};
        delete copy[verse];
        return copy;
      });
      setPage(0);
    }}>Restaurar estrofe {verse}</button>}
  </>;
}
