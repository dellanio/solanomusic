import { mkdir, readFile } from "node:fs/promises";
import { expect, test } from "vitest";
import { readProject } from "../../src/core/archive";
import { createScore } from "../../src/web/music";
import { button, check, current, dialog, scene } from "./accessible";
import { openStored } from "./stored-project";

for (const [width,format] of [[360,"MXL"],[1440,"MusicXML"]] as const) {
  test("SM-49 · localizar nota grave e recuperar a folha editável em " + width + " px", () => scene(async page => {
    await page.setViewportSize({width,height:width===360 ? 800 : 960});
    const score = createScore("Estudo de extensão", "synth-bass", 2);
    const bars = score.score.parts[0]!.measures;
    score.layouts.breaks.push(bars[1]!.id);
    bars[1]!.voices[0]!.events = [{kind:"note", id:"grave", midi:0, start:[0,1], duration:[1,1]}];
    await openStored(page,score);
    const downloads: string[] = [];
    page.on("download", file => downloads.push(file.suggestedFilename()));
    await button(page,"Exportar").click();
    await button(page,new RegExp("^Baixar " + format + ",")).click();
    await button(page,"Exportar").click();
    const failure = dialog(page,"Exportar").getByRole("alert").filter({hasText:"MusicXML"});
    await failure.waitFor();
    expect(await failure.textContent()).toContain("Exercício 2 · Baixo sintetizado, c. 1, pauta 1, voz 1 — MIDI 0");
    expect(await current(page)).toEqual(score);
    expect(downloads).toEqual([]);
    await failure.scrollIntoViewIfNeeded();
    await check(page,"limite-xml-" + width);
    await mkdir("build/qa",{recursive:true});
    await page.screenshot({path:"build/qa/limite-xml-" + width + ".png", scale:"css"});
    const [file] = await Promise.all([page.waitForEvent("download"),button(page,/^Baixar \.solano,/).click()]);
    const copy = await readProject(await readFile(await file.path()));
    expect(copy).toMatchObject({status:"ok",project:score});
    expect(downloads).toHaveLength(1);
  },width===360),45000);
}
