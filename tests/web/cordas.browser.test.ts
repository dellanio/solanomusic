import { mkdir, readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { createScore, writeAt } from "../../src/web/music";
import { messages } from "../core/play/sample";
import { button, check, current, dialog, scene } from "./accessible";
import { openStored, reloadStored } from "./stored-project";

const cases = [
  { instrument:"guitar", width:360, mode:"pitch", frets:[6,3], pitches:[45,59] },
  { instrument:"electric-guitar", width:1440, mode:"position", frets:[5,4], pitches:[44,60] },
] as const;

test.each(cases)("M07 · acorde em 5/8 com capo, $instrument em $width px", sample=>scene(async page=>{
  const { width, mode, instrument, frets, pitches } = sample;
  await page.setViewportSize({ width, height:width === 360 ? 800 : 960 });
  const p = createScore("Conferência da digitação", instrument, 1);
  const bar = p.score.parts[0]!.measures[0]!;
  bar.meter = [5,8];
  bar.groups = [2,3];
  for (const v of bar.voices) v.events[0]!.duration = bar.meter;
  const voice = bar.voices[0]!;
  const id = writeAt(voice, [0,1], [1,4], 45);
  const diagram = {
    strings:[64,59,55,50,45,40], capo:0, firstFret:1,
    frets:[0,0,0,5,4,5], fingers:[null,null,null,3,1,4],
  };
  // O Si da terceira corda também cabe na segunda solta. A escolha é manual.
  Object.assign(voice.events[0]!, {
    tab:{string:6,fret:5}, extra:[59], extraTabs:[{string:3,fret:4}], chord:"Lá9", diagram,
  });
  await openStored(page,p);
  const tab = page.locator('.staff [data-tab-event="'+id+'"]');
  await tab.nth(1).waitFor({state:"attached"});
  expect((await tab.allTextContents()).sort()).toEqual(["4","5"]);
  const before = await current(page);
  await button(page,"Afinação e TAB").first().click();
  const panel = dialog(page,"Afinação e TAB");
  const tuning = panel.locator("[name=tuning-6]");
  const confirm = button(page,"Confirmar");
  const review = button(page,"Conferir afinação");
  const preview = panel.getByRole("region",{ name:"Prévia da afinação" });
  await tuning.fill("47");
  expect(await review.count(), "Conferir a parte sem alterar o rascunho").toBe(1);
  await review.click();
  expect(await preview.innerText()).toMatch(/impossível.*compasso 1.*corda 6/i);
  expect(await current(page)).toEqual(before);
  await tuning.fill("38");
  expect(await preview.count()).toBe(0);
  expect(await panel.getByLabel(/Corda 6 · Ré2/).inputValue()).toBe("38");
  await panel.locator("[name=capo]").fill("1");
  await panel.locator("[name=retune]").selectOption(mode);
  await review.click();
  const text = await preview.innerText();
  expect(text).toMatch(/diagrama.*afinação/i);
  if (mode === "pitch") {
    expect(text).toContain("Corda 6 · casa 5 → 6");
    expect(text).toContain("Corda 3 · casa 4 → 3");
    expect(text).toContain("Som real · Lá2");
    expect(text).toContain("Escrita · Lá3");
  } else {
    expect(text).toContain("Corda 6 · casa 5");
    expect(text).toContain("Corda 3 · casa 4");
    expect(text).toContain("Som real · Lá2 → Sol♯2");
    expect(text).toContain("Escrita · Si4 → Dó5");
  }
  expect(await current(page)).toEqual(before);
  await check(page,"cordas-"+width);
  await mkdir("build/qa",{recursive:true});
  await preview.evaluate(el=>el.scrollIntoView({ block:"center" }));
  expect(await panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
  await page.screenshot({path:"build/qa/cordas-"+width+".png", scale:"css", animations:"disabled"});
  await confirm.click();
  await panel.waitFor({state:"hidden"});
  await page.waitForFunction(id=>JSON.parse(localStorage.getItem("solano:obra:"+id)!).project.score.revision===1,p.score.id);
  const saved = await current(page);
  expect(saved.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({
    id, midi:pitches[0], extra:[pitches[1]], tab:{string:6,fret:frets[0]},
    extraTabs:[{string:3,fret:frets[1]}], chord:"Lá9", diagram,
  });
  await reloadStored(page,saved.score.id);
  await tab.nth(1).waitFor({state:"attached"});
  expect((await tab.allTextContents()).sort()).toEqual(frets.map(String).sort());
  expect(await current(page)).toEqual(saved);

  await button(page,"Exportar").first().click();
  const [file] = await Promise.all([
    page.waitForEvent("download"),
    dialog(page,"Exportar").getByRole("button",{ name:/^Baixar MIDI,/, exact:true }).click(),
  ]);
  const bytes = await readFile(await file.path());
  const events = messages(bytes).slice(1).flat();
  for (const code of [9,8]) {
    expect(events.filter(e=>e.status>>4===code).map(e=>[e.tick,e.data[0]])).toEqual(
      pitches.map(midi=>[code===9 ? 0 : bytes.readUInt16BE(12),midi]));
  }
  expect(await current(page)).toEqual(saved);
}, sample.width===360),50000);
