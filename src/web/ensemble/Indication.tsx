import { useState } from "react";
import type { MusicEvent } from "../../core/model";
import type { Project } from "../../core/archive";
import { indicationNames, type Anchor, type LabelPosition } from "../../core/indications";
import { layoutFor } from "../../layout/part";
import { byId } from "../catalog";

type Props={
  project:Project;
  partId:string|undefined;
  event:MusicEvent;
  onPlace:(rule:LabelPosition|Anchor)=>void;
};

function label(feature:string) {
  if (feature==="chord") return "Cifra";
  if (feature==="text") return "Texto livre";
  return byId.get(feature.slice(5))?.label;
}

/** Um formulário separado do layout. Mudar de indicação descarta só a prévia. */
export function Indication({project,partId,event,onPlace}:Props) {
  const names=indicationNames(event).filter(label);
  const [choice,choose]=useState("");
  const [issue,setIssue]=useState("");
  if (!names.length) return null;
  const feature=names.includes(choice)?choice:names[0]!;
  const eventId=event.id;
  const match=(item:LabelPosition)=>item.eventId===eventId && item.feature===feature;
  const own=layoutFor(project,partId).positions?.find(match);
  const picked=own ?? layoutFor(project).positions?.find(match);
  const detail=own ? partId ? "Exceção desta parte":"Exceção da grade" :
    picked ? "Herdada da grade" : "Posição automática";
  return <details className="indication-settings">
    <summary>Posição da indicação{own?" · ajuste local":""}</summary>
    <fieldset className="channel" key={feature}>
      <legend>{detail}</legend>
      <label>Indicação selecionada<select value={feature} onChange={e=>{
        choose(e.currentTarget.value);setIssue("");
      }}>{names.map(n=><option key={n} value={n}>{label(n)}</option>)}</select></label>
      <label>Lado da pauta<select name="side" defaultValue={picked?.side??"auto"}>
        <option value="auto">Automático</option>
        <option value="above">Acima</option>
        <option value="below">Abaixo</option>
      </select></label>
      <div className="form-grid">
        <label>Horizontal (espaços)<input type="number" min="-8" max="8" step="0.25" name="dx" required defaultValue={picked?.dx??0}/></label>
        <label>Vertical (espaços)<input type="number" min="-8" max="8" step="0.25" name="dy" required defaultValue={picked?.dy??0}/></label>
      </div>
      <p className="helper">Um espaço é a distância entre duas linhas. Use valores positivos para mover à direita ou para baixo.
        {partId?" A mudança vale apenas nesta parte.":" Partes sem ajuste próprio acompanham a grade."}</p>
      <label className="flag"><input type="checkbox" name="conceal" defaultChecked={picked?.visible===false}/>Ocultar nesta vista</label>
      {issue && <p role="alert">{issue}</p>}
      <div className="ensemble-actions">
        <button type="button" className="primary" onClick={e=>{
          const group=e.currentTarget.closest("fieldset")!;
          const dx=group.querySelector<HTMLInputElement>('[name="dx"]')!;
          const dy=group.querySelector<HTMLInputElement>('[name="dy"]')!;
          if (!dx.checkValidity() || !dy.checkValidity()) {
            setIssue("Use valores de −8 a 8, em passos de 0,25 espaço.");
            (!dx.checkValidity()?dx:dy).focus();return;
          }
          const value=group.querySelector("select[name=side]") as HTMLSelectElement;
          const side=value.value==="above"?"above":value.value==="below"?"below":"auto";
          onPlace({feature,eventId,side,dx:dx.valueAsNumber,dy:dy.valueAsNumber,
            visible:!group.querySelector<HTMLInputElement>('[name="conceal"]')!.checked});
        }}>Aplicar posição</button>
        <button type="button" disabled={!own} className="outline" onClick={()=>onPlace({feature,eventId})}>Usar posição padrão</button>
      </div>
    </fieldset>
  </details>;
}
