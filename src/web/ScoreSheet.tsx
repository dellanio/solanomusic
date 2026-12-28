import type { CSSProperties } from "react";
import type { Project } from "../core/archive";
import type { Staff } from "../core/model";
import { layoutFor, type SystemRow } from "../layout/part";
import { Staff as MusicStaff, type StaffProps } from "./Staff";
import { rowMetrics } from "./engraveSvg";
import { instrumentFor } from "./music";
import "./score-sheet.css";

type Props = {
  project: Project;
  pages: SystemRow[][];
  partId?: string | undefined;
  active: Staff;
  selected: string[];
  cursor: StaffProps["cursor"];
  voice: number;
  printing: boolean;
  onPick: StaffProps["onPick"];
  onStaff: (id: string, measure: number) => void;
  onTitle: () => void;
  onInstrument: () => void;
};

export function ScoreSheet({
  project:p,pages,partId,active,selected,cursor,voice,printing,onPick,onStaff,onTitle,onInstrument,
}: Props) {
  const layout = layoutFor(p,partId);
  const multi = p.score.parts.length > 1 && !partId;
  const instrument = instrumentFor(p,active.id);
  const subtitle = multi ? "Grade geral" : instrument.name;
  const dimensions = layout.paper === "Carta" ? [215.9,279.4] : [210,297];
  const [width,height] = layout.landscape ? dimensions.reverse() : dimensions;
  const style = {
    "--paper-width": width+"mm",
    "--paper-height": height+"mm",
    "--paper-margin": (layout.margin ?? 15)+"mm",
    "--sheet-ratio": height!/width!,
    "--score-margin": (layout.margin ?? 15) / width! * 100+"%",
    "--score-gap": (layout.systemGap ?? 4) + "mm",
    "--staff-gap": (layout.staffGap ?? 2) + "mm",
  } as CSSProperties;
  return <>
    {printing && <style>{"@page { size: "+width+"mm "+height+"mm; margin:0 }"}</style>}
    {pages.map((rows, index) => (
      <article className={"paper"+(multi ? " grade" : "")+(printing?" proof":"")} style={style} key={index} aria-label={"Página "+(index+1)}>
        {index === 0 ? <div className="score-title">
          <button className="piece" onClick={onTitle}>{p.score.title}</button>
          <button className="instrument" onClick={onInstrument}>
            {subtitle}{p.layouts.view === "concert" ? " · som real" : ""}
          </button>
          {(p.layouts.composer || p.layouts.arranger) && <div className="credits">
            {[p.layouts.composer,p.layouts.arranger && "Arr. "+p.layouts.arranger].filter(Boolean).join(" · ")}
          </div>}
        </div> : <h2 className="later-title">{layout.heading || p.score.title}</h2>}
        <div className="systems">
          {rows.map(row => {
            const metrics = rowMetrics(row.staves.map(s => s.measures));
            return <section key={row.measures[0]!.id} data-bar={row.start + 1} className="system">
              {row.first && !layout.hideNumbers && <span className="exercise-number">{row.group + 1}.</span>}
              {row.staves.map((staff,index) => {
                const label = staff.instrument.abbr ?? staff.instrument.name;
                const grand = staff.lower || row.staves[index+1]?.partId === staff.partId;
                const title = staff.instrument.name + (grand ? staff.lower ? " · esquerda" : " · direita" : "");
                const shown = staff.measures[0]!.voices[voice] ? voice : 0;
                return <div className={"part-line"+(grand?" paired":"")} key={staff.id} data-staff={staff.id}>
                  {(multi || grand) && <button type="button" className="part-name"
                    aria-label={"Selecionar "+title} aria-pressed={active.id===staff.id}
                    onClick={()=>onStaff(staff.id,row.start)} title={title}>
                    {staff.lower ? "M.E." : grand && !multi ? "M.D." : label}
                  </button>}
                  <MusicStaff measures={staff.measures} printing={printing}
                    label={title} metrics={metrics} instrument={staff.instrument}
                    staffSize={layout.staffSize ?? 7} showTab={layout.showTab !== false}
                    selected={selected} cursor={cursor} voice={shown}
                    offset={staff.offset} onPick={onPick}/>
                </div>;
              })}
            </section>;
          })}
        </div>
        <span className="folio">{layout.footer && layout.footer + " · "}{index + 1}</span>
      </article>
    ))}
  </>;
}
