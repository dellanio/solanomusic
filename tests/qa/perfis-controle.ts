import { expect } from "vitest";
import { readFileSync } from "node:fs";
import { readProject, writeProject } from "../../src/core/archive";
import { profile, checkRange } from "../../src/core/instruments/profile";
import { setHit } from "../../src/core/instruments/kit";
import { tabPitch } from "../../src/core/instruments/tab";
import { fraction } from "../../src/core/time";
import { defaults } from "../../src/web/edit";
import { createScore, locate } from "../../src/web/music";
import { writePosition } from "../../src/web/revision";

export const lines={treble:30,bass:18,alto:24,tenor:22,percussion:30};
type Clef=keyof typeof lines;
export type Anchor={id:string; measure:string; pitch:number; clef:Clef; kitStep:number|null; tab:string|null};
export type Fixture={
  id:string;name:string;clef:Clef;lines:number;grand:boolean;offset:number;diatonic:number;
  pitches:[number,number,number,number];program:number|null;
};

// A referência fica fora do catálogo em execução. Uma alteração de uma altura,
// clave ou transposição exige uma revisão explícita da ficha correspondente.
function fixtures():Fixture[] {
  const text=readFileSync("docs/qa/perfis.md","utf8");
  const rows:Fixture[]=[];
  for (const line of text.split(/\r?\n/)) {
    const cells=line.split("|").map(cell=>cell.trim());
    const match=/^(.+) \(\x60([a-z0-9-]+)\x60\)$/.exec(cells[1] ?? "");
    if (!match) continue;
    const [,name,id]=match;
    const [offset,diatonic]=cells[3]!.split("/").map(Number);
    const [low,high,min,max]=cells[4]!.split(/\s*[/–]\s*/).map(Number);
    const clef=cells[2]!.startsWith("Sol") ? "treble" : cells[2]!.startsWith("Fá") ? "bass" :
      cells[2]!.startsWith("Dó na 3ª") ? "alto" : cells[2]!.startsWith("Percussão") ? "percussion" : null;
    if (!id || !name || !clef || ![low,high,min,max,offset,diatonic].every(Number.isInteger)) {
      throw new Error("Ficha incompleta para "+id);
    }
    rows.push({id,name,clef,lines:Number(/, (\d+)/.exec(cells[2]!)?.[1]),grand:cells[2]!.includes("dupla"),
      offset:offset!,diatonic:diatonic!,pitches:[min!,low!,high!,max!],
      program:clef==="percussion" ? null : Number(cells[5]!.split(" ")[0])});
  }
  return rows;
}
export const cases=fixtures();

export async function editAndReopen(row:Fixture) {
  const instrument=profile(row.id);
  const [absoluteLow,low,high,absoluteHigh]=row.pitches;
  expect(instrument).toMatchObject({name:row.name,clef:row.clef,lines:row.lines,low,high,absoluteLow,absoluteHigh,
    writtenOffset:row.offset,writtenDiatonic:row.diatonic});
  expect(instrument.grand ?? false).toBe(row.grand);
  expect(instrument.percussion ?? false).toBe(row.program===null);
  if (row.program!==null) expect(instrument.program).toBe(row.program);
  for (const outside of [absoluteLow-1,absoluteHigh+1]) expect(checkRange(instrument,outside)).toBe("outside");
  for (const pitch of row.pitches) {
    expect(checkRange(instrument,pitch)).toBe(pitch<low || pitch>high ? "warning" : "inside");
  }
  let project=createScore("Ficha "+row.id,row.id,1);
  const anchors:Anchor[]=[];
  for (const [quarter,pitch] of row.pitches.entries()) {
    const part=project.score.parts[0]!;
    const lower=row.grand && quarter<2;
    const measure=(lower ? part.staves![0]! : part).measures[0]!;
    const hit=instrument.kit?.find(item=>item.midi===pitch);
    if (instrument.percussion && !hit) throw new Error("O extremo não pertence ao mapa de golpes.");
    const voiceId=measure.voices[(hit?.voice ?? 1)-1]!.id;
    const start=fraction(quarter,4);
    const initial=structuredClone(project);
    const edited=writePosition(project,{voiceId,start,ids:[]},defaults,pitch);
    expect(project).toEqual(initial);
    project=edited.p;
    const {e}=locate(project,voiceId,start);
    if (e.kind!=="note") throw new Error("O editor não gerou a nota solicitada.");
    if (hit) setHit(instrument,e,hit.id);
    if (instrument.strings) {
      expect(e.tab,"Digitação ausente no extremo").toBeDefined();
      expect(tabPitch(instrument,e.tab!)).toBe(pitch);
    }
    expect(e.midi).toBe(pitch);
    anchors.push({id:e.id,measure:measure.id,pitch,clef:lower ? "bass" : row.clef,
      kitStep:hit ? 2*(hit.line-1+Math.floor((5-row.lines)/2)) : null,tab:e.tab ? String(e.tab.fret) : null});
  }
  expect(project.score.revision).toBe(4);
  const native=await writeProject(project);
  const result=await readProject(native);
  if(result.status!=="ok") throw new Error("Falha ao reabrir a edição nativa.");
  expect(result.project).toEqual(project);
  expect(result.project.instruments).toEqual([instrument]);
  return {project:result.project,anchors,nativeSize:native.byteLength};
}
