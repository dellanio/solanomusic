import { mkdir,readFile,writeFile } from "node:fs/promises";
import { expect,test } from "vitest";
import { createScore,writeAt } from "../../src/web/music";
import { openStored,reloadStored } from "./stored-project";
import { button,check,current,dialog,scene } from "./accessible";

test("SM-18 · uma referência coral visível só na parte acompanha a entrada, a quebra e o PDF",()=>scene(async page=>{
  await page.setViewportSize({width:1440,height:980});
  const p=createScore("Respiração",["soprano","contralto"],4);
  const [s,a]=p.score.parts;
  const ids=["En-","tra","_","já"].map((word,i)=>{
    const v=s!.measures[i]!.voices[0]!;
    const id=writeAt(v,[1,4],[1,4],65);
    const note=v.events.find(e=>e.id===id)!;
    Object.assign(note,{lyrics:[word]});
    return id;
  });
  const v=a!.measures[1]!.voices[0]!;
  writeAt(v,[1,4],[1,4],60);
  Object.assign(v.events.find(e=>e.kind==="note")!,{lyrics:["Som"]});
  await openStored(page,p);
  const view=page.getByLabel("Vista da partitura");
  await view.selectOption(a!.id);
  await button(page,"Página").first().click();
  const menu=dialog(page,"Página e exercícios");
  const section=menu.getByText("Letras de referência",{exact:true});
  expect(await section.count()).toBe(1);
  await section.click();
  const option=menu.getByRole("checkbox",{name:/Soprano.*voz 1.*estrofe 1/i});
  await option.check();
  await menu.getByLabel("Nova linha antes de").fill("3");
  await check(page,"letra-referencia");
  await button(page,"Aplicar diagramação").click();
  await menu.waitFor({state:"hidden"});
  const guide=page.locator(".workspace [data-lyric-guide]");
  await guide.first().waitFor();
  expect(await guide.allTextContents()).toEqual(["En","tra","já"]);
  expect(await page.locator(".workspace [data-syllable]").allTextContents()).toEqual(["Som"]);
  expect(await page.locator(".workspace .system").nth(1).locator('[data-melisma="'+ids[2]+'"]').count()).toBe(1);
  const tail=page.locator(".workspace .system").first().locator('[data-extend-through="'+ids[1]+'"]');
  expect(await tail.count()).toBe(1);
  const blank=await tail.evaluate(el=>{
    const svg=el.closest("svg")!;
    return svg.viewBox.baseVal.width-Number(el.getAttribute("x2"));
  });
  expect(blank).toBeLessThanOrEqual(8);
  const align=await page.locator(".workspace .system").first().evaluate(row=>{
    const a=row.querySelector('[data-lyric-guide] ~ [data-lyric-guide]')!;
    const b=row.querySelector("[data-syllable]")!;
    return Math.abs(Number(a.getAttribute("x"))-Number(b.getAttribute("x")));
  });
  expect(align).toBeLessThan(1);
  expect((await current(page)).score.parts).toEqual(p.score.parts);
  await mkdir("build/qa",{recursive:true});
  await page.screenshot({path:"build/qa/referencia-coro-1440.png",scale:"css"});
  await view.selectOption("");
  expect(await guide.count()).toBe(0);
  await reloadStored(page,p.score.id);
  await view.selectOption(a!.id);
  await guide.first().waitFor();
  await button(page,"Exportar").first().click();
  await button(page,"Ver prova").click();
  const preview=dialog(page,"Exportar");
  expect(await preview.locator("[data-lyric-guide]").count()).toBe(3);
  const [download]=await Promise.all([page.waitForEvent("download"),button(page,/^Baixar PDF,/).click()]);
  await writeFile("build/qa/referencia-coro.pdf",await readFile(await download.path()));
  expect((await current(page)).score.parts).toEqual(p.score.parts);
}),45000);

test("SM-18 · a continuação escolhe uma estrofe, atravessa a página e acaba no mesmo exercício",()=>scene(async page=>{
  const p=createScore("Extensão","soprano",4);
  const [s]=p.score.parts;
  const ids=[["Vem","Um"],["_","dois"],["_","três"],["_","quatro"]].map((lyrics,i)=>{
    const v=s!.measures[i]!.voices[0]!;
    const id=writeAt(v,[1,4],[1,4],63);
    Object.assign(v.events.find(e=>e.id===id)!,{lyrics});
    return id;
  });
  p.layouts.overrides=[{columns:1,pageBreaks:[s!.measures[1]!.id]}];
  // Uma letra importada com "_" solto na atividade seguinte não estende a anterior.
  p.layouts.breaks=[s!.measures[3]!.id];
  await openStored(page,p);
  const rows=page.locator(".workspace .system");
  await rows.first().waitFor();
  expect(await rows.count()).toBe(4);
  const tails=page.locator(".workspace [data-extend-through]");
  expect(await tails.evaluateAll(tags=>tags.map(t=>[t.getAttribute("data-extend-through"),
    t.getAttribute("data-verse")]))).toEqual([[ids[0],"1"],[ids[1],"1"]]);
  expect(await rows.nth(1).locator("[data-melisma]").count()).toBe(1);
  expect(await rows.nth(2).locator("[data-melisma]").count()).toBe(1);
  expect((await current(page)).score).toEqual(p.score);
}),35000);
