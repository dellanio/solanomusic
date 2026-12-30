import { mkdir } from "node:fs/promises";
import { expect, test } from "vitest";
import { button, check, current, dialog, scene } from "./accessible";

test("SM-08 a busca aceita acentos e a prévia dá o total de pautas, pulsação e anacruse", () => scene(async page=>{
  await button(page,"Nova partitura").tap();
  const modal=dialog(page,"Nova partitura");
  const search=modal.getByRole("searchbox",{name:"Buscar instrumento"});
  await search.fill("violao de sete");
  await modal.locator("select[name=instrument]").selectOption("guitar7");
  await search.fill("");
  await modal.locator("select[name=instrument]").selectOption("piano");
  await modal.getByText("Tom, compasso e andamento",{exact:true}).click();
  await modal.locator("select[name=key]").selectOption("Bb");
  await modal.getByLabel("Fórmula de compasso").fill("6/8");
  await modal.getByLabel("Grupos de pulsação").fill("3+3");
  await modal.locator("select[name=tempoUnit]").selectOption("3/8");
  await modal.locator("input[name=bpm]").fill("84");
  await modal.locator("input[name=pickup]").fill("1/8");
  const preview=modal.getByRole("status",{name:"Prévia da partitura"});
  await preview.scrollIntoViewIfNeeded();
  await check(page,"criar-piano");
  expect(await preview.textContent()).toMatch(/2 pautas.*6\/8.*84.*1\/8/);
  await mkdir("build/qa",{recursive:true});
  for(const width of [360,768,1024,1440]){
    await page.setViewportSize({width,height:width===360?800:960});
    await preview.scrollIntoViewIfNeeded();
    expect(await modal.evaluate(el=>el.scrollWidth-el.clientWidth)).toBeLessThanOrEqual(1);
    await page.screenshot({path:"build/qa/criacao-"+width+".png",scale:"css"});
  }
  await button(page,"Criar partitura").click();
  await modal.waitFor({state:"hidden"});
  const p=await current(page);
  expect(p.layouts).toMatchObject({bpm:84,tempoUnit:[3,8]});
  expect(p.score.parts[0]!.staves![0]!.measures[0]).toMatchObject({key:"Bb",pickup:[1,8]});
  await button(page,/^Ir para compasso e tempo/).filter({hasText:/Tempo 1/}).waitFor();
},true),35000);

test("SM-08 guardar uma formação não muda a peça aberta e o modelo sobrevive à reabertura offline",()=>scene(async page=>{
  await page.keyboard.press("Control+s");
  const before=await current(page);
  await button(page,"Nova partitura").click();
  const modal=dialog(page,"Nova partitura");
  await modal.getByText("Meus modelos",{exact:true}).click();
  await modal.getByLabel("Nome do modelo").fill("Prática de sopro");
  await button(page,"Guardar formação atual").click();
  await modal.getByText("Modelo guardado neste navegador.",{exact:true}).waitFor();
  await modal.getByRole("button",{name:"Cancelar",exact:true}).click();
  expect(await current(page)).toEqual(before);
  await page.reload();
  await button(page,"Nova partitura").click();
  await modal.locator("select[name=instrument]").selectOption({label:"Prática de sopro"});
  await button(page,"Criar partitura").click();
  await modal.waitFor({state:"hidden"});
  const after=await current(page);
  expect(after.instruments).toEqual(before.instruments);
  expect(after.score.id).not.toBe(before.score.id);
  expect(after.score.parts[0]!.measures[0]!.voices[0]!.events[0]!.kind).toBe("rest");
}),35000);
