import { expect, test } from "vitest";
import { parseProject, readProject, writeProject, type Project } from "../../../src/core/archive";
import type { Measure } from "../../../src/core/model";
import { midiBytes } from "../../../src/core/play/midi";
import { timeline } from "../../../src/core/play/timeline";
import { connect } from "../../../src/core/ties";
import type { Fraction } from "../../../src/core/time";
import { createScore, writeAt } from "../../../src/web/music";

type Player = { id: string; name: string };
type Place = { index: number; at: Fraction };
type Input = { partId: string; player: Player; from: Place; to: Place; release?: boolean };
type Cue = { playerId: string; partId: string; measureId: string; index: number; at: Fraction;
  label: string; gap: Fraction | null; kind: string };
type Plan = {
  player: Player; warnings: string[]; cues: Cue[];
  periods: { partId: string; staffIds: string[]; instrumentId: string; version: number; from: Place; to: Place }[];
  notes: { id: string; staffId: string; partId: string; voiceId: string; at: Fraction;
    index: number; duration: Fraction; real: number[]; written: number[] }[];
};
type API = {
  previewPlayer: (p: Project, input: Input) => { project: Project; plan: Plan };
  playerPlan: (p: Project, playerId: string) => Plan;
  playerCues: (p: Project, partId: string) => Cue[];
};
const loaded = import.meta.glob<API>("../../../src/core/instruments/players.ts",{eager:true})["../../../src/core/instruments/players.ts"];
function api() {
  expect(loaded?.previewPlayer).toBeTypeOf("function");
  return loaded!;
}
const section = { id:"madeiras-1", name:"Madeiras 1" };
const second = { id:"madeiras-2", name:"Madeiras 2" };
const at = (index: number, n = 0, d = 1): Place => ({ index, at:[n,d] });
function use(p: Project, part: number, from = at(0), to = at(p.score.parts[0]!.measures.length-1,1)): Input {
  return { partId:p.score.parts[part]!.id, player:section, from, to };
}
function note(m: Measure, start: Fraction, pitch: number, duration: Fraction = [1,4], voice = 0) {
  const v = m.voices[voice]!;
  const id = writeAt(v,start,duration,pitch);
  const item = v.events.find(e=>e.id===id)!;
  if (item.kind!=="note") throw new Error("A amostra precisa de uma nota.");
  return item;
}

test("SM-36 · o mesmo intérprete passa da flauta ao clarinete e volta sem dobrar o áudio nem transpor duas vezes", async () => {
  const {previewPlayer,playerPlan,playerCues} = api();
  const p = createScore("Trocas de leitura",["flute","clarinet"],3);
  const [a,b] = p.score.parts;
  const first = note(a!.measures[0]!,[1,4],60);
  const middle = note(b!.measures[1]!,[1,4],60);
  middle.extra = [64,67];
  note(a!.measures[2]!,[0,1],67);
  Object.assign(a!.measures[0]!.voices[0]!.events.at(-1)!,{hidden:true});
  const before = structuredClone(p);
  const flute = previewPlayer(p,use(p,0));
  expect(flute.project.score.revision).toBe(1);
  const {project,plan} = previewPlayer(flute.project,use(p,1));
  expect(project.score.revision).toBe(2);
  expect(p).toEqual(before);
  expect(plan.player).toEqual(section);
  expect(plan.periods).toHaveLength(2);
  expect(plan.periods).toContainEqual(expect.objectContaining({partId:b!.id,staffIds:[b!.id],
    instrumentId:b!.instrumentId,version:p.instruments[1]!.version ?? 1,from:at(0),to:at(2,1)}));
  expect(plan.notes).toHaveLength(3);
  expect(plan.notes[0]).toMatchObject({id:first.id,real:[60],written:[60]});
  expect(plan.notes[1]).toMatchObject({id:middle.id, real:[60,64,67], written:[62,66,69],
    index:1, at:[1,4], duration:[1,4], voiceId:b!.measures[1]!.voices[0]!.id});
  expect(plan.cues.map(c=>[c.index,c.partId,c.kind,c.gap])).toEqual([
    [0,a!.id,"entry",null],[1,b!.id,"change",[3,4]],[2,a!.id,"change",[1,2]],
  ]);
  expect(plan.warnings).toEqual([]);
  const cues = playerCues(project,b!.id);
  expect(cues).toHaveLength(1);
  expect(cues[0]).toMatchObject({playerId:section.id,measureId:b!.measures[1]!.id,at:[1,4]});
  expect(cues[0]!.label).toMatch(/Madeiras 1.*trocar para.*clarinete/i);
  expect(playerPlan(project,section.id)).toEqual(plan);
  expect(project.instruments).toEqual(before.instruments);
  expect(project.layouts).toEqual(before.layouts);
  for (const [index,bar] of before.score.parts[0]!.measures.entries())
    expect(project.score.parts[0]!.measures[index]!.voices).toEqual(bar.voices);
  expect(midiBytes(project)).toEqual(midiBytes(before));
  expect(timeline(project)).toEqual(timeline(before));
  expect(await readProject(await writeProject(project))).toEqual({status:"ok",project});
  expect(await readProject(await writeProject(before))).toEqual({status:"ok",project:before});
});

test("SM-36 · as duas mãos podem soar juntas, mas a sustentação da esquerda impede outro instrumento", () => {
  const {previewPlayer} = api();
  const p = createScore("Ocupação",["piano","flute"],1);
  const piano = p.score.parts[0]!, lower = piano.staves![0]!;
  note(piano.measures[0]!,[1,4],66);
  const bottom = note(lower.measures[0]!,[1,4],47,[1,2],2);
  Object.assign(bottom,{crossStaff:true});
  const {project,plan} = previewPlayer(p,use(p,0));
  expect(plan.periods[0]!.staffIds).toEqual([piano.id,lower.id]);
  expect(plan.notes.filter(n=>n.id===bottom.id)).toEqual([expect.objectContaining({staffId:lower.id,real:[47]})]);
  expect(plan.cues).toHaveLength(1);
  expect(()=>previewPlayer(p,{...use(p,0),partId:lower.id})).toThrow(/parte/i);
  const overlap = structuredClone(project);
  note(overlap.score.parts[1]!.measures[0]!,[1,2],60);
  const snapshot = structuredClone(overlap);
  expect(()=>previewPlayer(overlap,use(overlap,1))).toThrow(/sobreposição.*compasso 1/i);
  expect(overlap).toEqual(snapshot);
  expect(()=>previewPlayer(overlap,{...use(overlap,1),player:second})).not.toThrow();
  note(project.score.parts[1]!.measures[0]!,[3,4],60);
  const adjacent = previewPlayer(project,use(project,1));
  expect(adjacent.plan.cues[1]!.gap).toEqual([0,1]);
  expect(adjacent.plan.warnings.join(" ")).toMatch(/sem pausa/i);
});

test("SM-36 · trocar por intervalo preserva as pontas da ligadura e libera só o trecho escolhido", () => {
  const {previewPlayer,playerCues} = api();
  const p = createScore("Sustentação","clarinet",2);
  const [a,b] = p.score.parts[0]!.measures;
  const left = note(a!,[3,4],62);
  const right = note(b!,[0,1],62);
  Object.assign(left,connect(left,right,"tie"));
  expect(()=>previewPlayer(p,use(p,0,at(0,7,8),at(1,1)))).toThrow(/cort.*nota|nota.*cort/i);
  expect(()=>previewPlayer(p,use(p,0,at(0),at(0,1)))).toThrow(/ligadura/i);
  expect(()=>previewPlayer(p,use(p,0,at(1),at(1,1)))).toThrow(/ligadura/i);
  const all = previewPlayer(p,use(p,0)).project;
  const before = structuredClone(all);
  expect(()=>previewPlayer(all,{...use(p,0),player:second})).toThrow(/vínculo|outro|ocupad/i);
  expect(()=>previewPlayer(all,{...use(p,0,at(1),at(1,1)),release:true})).toThrow(/ligadura/i);
  expect(all).toEqual(before);
  const release = previewPlayer(all,{...use(p,0,at(0,3,4),at(1,1,4)),release:true});
  expect(release.plan.periods.map(item=>[item.from,item.to])).toEqual([
    [at(0),at(0,3,4)],[at(1,1,4),at(1,1)],
  ]);
  expect(release.plan.notes).toEqual([]);
  expect(midiBytes(release.project)).toEqual(midiBytes(before));
  const done = previewPlayer(release.project,{...use(p,0),release:true});
  expect(done.plan.periods).toEqual([]);
  expect(playerCues(done.project,p.score.parts[0]!.id)).toEqual([]);
});

test("SM-36 · um exercício novo reinicia a identificação e a anacruse encurta a pausa da troca", () => {
  const {previewPlayer} = api();
  const p = createScore("Atividades",["flute","clarinet"],3);
  const [a,b] = p.score.parts;
  p.layouts.breaks.push(a!.measures[2]!.id);
  for (const part of p.score.parts) {
    const first = part.measures[0]!;
    first.pickup = [3,8];
    for (const voice of first.voices) voice.events[0]!.duration = [3,8];
  }
  note(a!.measures[0]!,[0,1],60,[1,8]);
  note(b!.measures[1]!,[1,8],64);
  note(a!.measures[2]!,[1,2],60);
  const a1 = previewPlayer(p,use(p,0)).project;
  const r = previewPlayer(a1,use(p,1));
  expect(r.plan.cues.map(c=>[c.index,c.kind,c.gap])).toEqual([
    [0,"entry",null],[1,"change",[3,8]],[2,"entry",null],
  ]);
  expect(r.plan.periods).toHaveLength(4);
});

test("SM-36 · o leitor recusa músico inexistente, duplicidade, intervalo malformado e vínculo em pauta auxiliar", () => {
  const {previewPlayer} = api();
  const p = createScore("Validação","piano",1);
  const good = previewPlayer(p,use(p,0)).project;
  const span = {playerId:section.id,from:[0,1],to:[1,1]};
  for (const values of [
    [], [span,span], [{...span,playerId:"x"}], [{...span,to:[0,1]}], [{...span,from:[0,2]}],
    [{...span,to:[5,4]}], [{...span,to:[1,0]}], [{...span,uid:"dado inválido"}],
  ]) {
    const bad = structuredClone(good);
    Object.assign(bad.score.parts[0]!.measures[0]!,{players:values});
    expect(()=>parseProject(bad)).toThrow();
  }
  const left = structuredClone(good);
  Object.assign(left.score.parts[0]!.staves![0]!.measures[0]!,{players:[span]});
  expect(()=>parseProject(left)).toThrow(/principal|auxiliar|pauta/i);
  for (const players of [[section,section],[{...section,name:" "}],[{...section,userId:"x"}],[]]) {
    const bad = structuredClone(good);
    Object.assign(bad.score,{players});
    expect(()=>parseProject(bad)).toThrow();
  }
});
