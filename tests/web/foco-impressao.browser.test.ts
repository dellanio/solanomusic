import { mkdir } from "node:fs/promises";
import { expect, test } from "vitest";
import { renameExercise } from "../../src/core/exercises";
import { createScore } from "../../src/web/music";
import { button, check, current, dialog, enter, focus, scene, tab } from "./accessible";
import { openStored } from "./stored-project";

for (const [width,height,scope] of [
  [360,800,"isolado"], [720,540,"partitura"], [768,1024,"isolado"],
  [1024,768,"folha"], [1440,960,"folha"],
] as const) {
  test("SM-57 · corrigir o título da prova pelo teclado em " + width + " px", () => scene(async page => {
    await page.setViewportSize({width,height});
    const scoreTitle=scope==="partitura";
    const bad="Caminhos 🧭";
    const original=createScore(scoreTitle ? bad : "Dueto de estudo",["flute","clarinet"],4);
    const bars=original.score.parts[0]!.measures;
    original.layouts.breaks=[bars[0]!.id,bars[2]!.id];
    renameExercise(original,0,"Abertura");
    renameExercise(original,1,scoreTitle ? "Resposta" : bad);
    await openStored(page,original);
    await enter(page,button(page,"Exportar"));
    const panel=dialog(page,"Exportar");
    const block=panel.getByLabel("Exercício da exportação");
    const part=panel.getByLabel("Escopo da exportação");
    if (scope==="isolado") {
      await tab(page,block);
      await page.keyboard.press("End");
    }
    await tab(page,part);
    await page.keyboard.press("End");
    await enter(page,button(page,"Ver prova"));
    const warning=panel.getByRole("button",{name:/glifo U\+1F9ED/i});
    await warning.waitFor();
    expect(await button(page,"Baixar PDF").isDisabled()).toBe(true);
    const title=scoreTitle ? "Título da partitura" : "Título do exercício";
    const field=dialog(page,title).getByRole("textbox",{name:title});
    const back=button(page,"Voltar à prova");
    for (const save of [false,true]) {
      await enter(page,warning);
      expect(await field.isVisible(),"O alerta precisa abrir o título correspondente").toBe(true);
      await focus(field,"O título precisa receber o foco de edição");
      expect(await field.inputValue()).toBe(bad);
      await page.keyboard.press("Control+a");
      await page.keyboard.type("Caminhos");
      if (save && (width===360 || width===1440)) {
        await check(page,"titulo-exercicio-"+width);
        await mkdir("build/qa",{recursive:true});
        await page.screenshot({path:"build/qa/titulo-exercicio-"+width+".png",scale:"css"});
      }
      await page.keyboard.press(save ? "Enter" : "Escape");
      await field.waitFor({state:"hidden"});
      await focus(back,"Fechar o título deve devolver o teclado à prova");
      if(!save) expect(await current(page)).toEqual(original);
      await page.keyboard.press("Enter");
      await panel.waitFor();
      expect(await block.inputValue()).toBe(scope==="isolado" ? "1" : "-1");
      expect(await part.inputValue()).toBe(original.score.parts[1]!.id);
      if (!save) await warning.waitFor();
    }
    await panel.getByText("Nenhum alerta na prova.",{exact:true}).waitFor();
    expect(await button(page,"Baixar PDF").isEnabled()).toBe(true);
    const expected=structuredClone(original);
    expected.score.revision++;
    if(scoreTitle) expected.score.title="Caminhos";
    else renameExercise(expected,1,"Caminhos");
    expect(await current(page)).toEqual(expected);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+z");
    expect(await current(page)).toEqual(original);
  }),45000);
}
