import { applyOverride, layoutFor } from "../../layout/part";
import type { Project } from "../../core/archive";
import { instrumentFor } from "../music";
import { guideChoices,guideKey } from "../../layout/lyric-guides";

function barIds(p:Project,partId?:string) {
  return (partId?p.score.parts.find(part=>part.id===partId)!:p.score.parts[0]!).measures.map(m=>m.id);
}
export function updateLayout(p:Project,partId:string|undefined,form:FormData) {
  const ids=barIds(p,partId);
  const get=(key:string)=>String(form.get(key)??"").trim();
  function parse(key:string) {
    if (!get(key)) return [];
    return Array.from(new Set(get(key).split(/[,\s]+/).filter(Boolean).map(token=>{
      const bar=Number(token);
      if (!Number.isInteger(bar) || bar<2 || !ids[bar-1]) throw new Error("Confira a quebra antes do compasso "+token+".");
      return ids[bar-1]!;
    })));
  }
  const subset=!partId && form.has("chooseStudy");
  const study=subset?form.getAll("studyParts").map(String):undefined;
  if(study && !study.length) throw new Error("Escolha pelo menos um instrumento para a grade de estudo.");
  const wanted=new Set(form.getAll("lyricGuides").map(String));
  const guides=partId && form.has("chooseGuides")?guideChoices(p,partId,layoutFor(p,partId).lyricGuides)
    .map(option=>option.item).filter(line=>wanted.has(guideKey(line))):undefined;
  if(guides && (guides.length!==wanted.size || guides.length>16))
    throw new Error("Escolha até 16 linhas de referência disponíveis.");
  p.layouts.composer=get("composer");
  p.layouts.arranger=get("arranger");
  applyOverride(p,partId,{
    ...(guides?{lyricGuides:guides.length?guides:undefined}:{}),
    ...(study?{studyParts:study.length===p.score.parts.length?undefined:study}:{}),
    columns:Number(get("columns")),margin:Number(get("margin")),staffSize:Number(get("staffSize")),
    staffGap:Number(get("staffGap")),systemGap:Number(get("systemGap")),landscape:form.has("landscape"),
    align:get("align")==="justify"?"justify":get("align")==="center"?"center":"top",
    multiRest:form.has("multiRest"),hideEmpty:form.has("hideEmpty"),hideNumbers:form.has("hideNumbers"),showTab:!form.has("hideTab"),
    paper:get("paper")==="Carta"?"Carta":"A4",heading:get("heading"),footer:get("footer"),
    systemBreaks:parse("systems"),pageBreaks:parse("pages"),
  });
}

export function LayoutSettings({p,partId,onApply,onReset}:{
  p:Project;
  partId:string|undefined;
  onApply:(form: FormData)=>void;
  onReset:()=>void;
}) {
  const settings=layoutFor(p,partId);
  const lines=partId?guideChoices(p,partId,settings.lyricGuides):[];
  const selected=new Set(settings.lyricGuides?.map(guideKey));
  const ids=barIds(p,partId);
  const numbers=(list?:string[])=>list?.map(id=>ids.indexOf(id)+1).join(", ")??"";
  return <fieldset className="channel">
    <legend>{partId?"Somente esta parte":"Diagramação da grade"}</legend>
    <div className="form-grid">
      <label>Compassos por sistema<input name="columns" type="number" min={1} max={16} required defaultValue={settings.columns??4}/></label>
      <label>Papel<select name="paper" defaultValue={settings.paper??"A4"}><option>A4</option><option>Carta</option></select></label>
      <label>Nova linha antes de<input name="systems" placeholder="Ex. 3, 7" defaultValue={numbers(settings.systemBreaks)}/></label>
      <label>Nova página antes de<input name="pages" placeholder="Ex. 5" defaultValue={numbers(settings.pageBreaks)}/></label>
    </div>
    {lines.length>0 && <details>
      <summary>Letras de referência</summary>
      <p>Mostre a entrada de outra voz abaixo da sua pauta. A letra segue a origem, sem acrescentar notas nem mudar o som.</p>
      <input type="hidden" name="chooseGuides" value="1"/>
      {lines.map(({item,label})=><label className="flag" key={guideKey(item)}>
        <input type="checkbox" name="lyricGuides" value={guideKey(item)} defaultChecked={selected.has(guideKey(item))}/>
        {label}
      </label>)}
    </details>}
    {!partId && p.score.parts.length>1 && <details className="study-parts">
      <summary>Instrumentos da grade de estudo</summary>
      <p>Escolha o que imprimir no PDF da grade. O editor, as partes avulsas e o áudio conservam todos os instrumentos.</p>
      <input type="hidden" name="chooseStudy" value="1"/>
      {p.score.parts.map((part,i)=><label className="flag" key={part.id}>
        <input type="checkbox" name="studyParts" value={part.id}
          defaultChecked={!settings.studyParts || settings.studyParts.includes(part.id)}/>
        {i+1}. {instrumentFor(p,part.id).name}
      </label>)}
    </details>}
    <details><summary>Margens, pauta e créditos</summary>
      <div className="form-grid">
        <label>Margem (mm)<input type="number" name="margin" min={5} max={40} step={0.5} defaultValue={settings.margin??15}/></label>
        <label>Pauta (mm)<input type="number" name="staffSize" min={4} max={10} step={0.5} defaultValue={settings.staffSize??7}/></label>
        <label>Entre pautas (mm)<input type="number" name="staffGap" min={0} max={20} step={0.5} defaultValue={settings.staffGap??2}/></label>
        <label>Entre sistemas (mm)<input type="number" name="systemGap" min={0} max={35} step={0.5} defaultValue={settings.systemGap??4}/></label>
        <label>Alinhamento vertical
          <select name="align" defaultValue={settings.align??"top"}>
            <option value="top">No alto</option>
            <option value="center">Centralizar sistemas</option>
            <option value="justify">Distribuir na página</option>
          </select>
        </label>
        <label>Compositor<input name="composer" maxLength={120} defaultValue={p.layouts.composer}/></label>
        <label>Arranjador<input name="arranger" maxLength={120} defaultValue={p.layouts.arranger}/></label>
        <label>Cabeçalho<input name="heading" maxLength={120} defaultValue={settings.heading}/></label>
        <label>Rodapé<input name="footer" maxLength={120} defaultValue={settings.footer}/></label>
      </div>
      <label className="flag"><input type="checkbox" name="landscape" defaultChecked={settings.landscape}/>Paisagem</label>
      <label className="flag"><input type="checkbox" name="hideEmpty" defaultChecked={settings.hideEmpty}/>Ocultar pautas vazias</label>
      {(partId || p.score.parts.length===1) && <label className="flag">
        <input type="checkbox" name="multiRest" defaultChecked={settings.multiRest}/>Agrupar pausas na impressão
      </label>}
      <label className="flag"><input type="checkbox" name="hideNumbers" defaultChecked={settings.hideNumbers}/>Ocultar números de exercício</label>
      <label className="flag"><input type="checkbox" name="hideTab" defaultChecked={settings.showTab===false}/>Ocultar TAB</label>
    </details>
    <div className="ensemble-actions">
      <button type="button" className="primary" onClick={e=>{
        const form=e.currentTarget.form!;
        if (form.reportValidity()) onApply(new FormData(form));
      }}>Aplicar diagramação</button>
      <button type="button" className="outline" onClick={onReset}>Restaurar layout</button>
    </div>
  </fieldset>;
}
