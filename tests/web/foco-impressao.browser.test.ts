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
    expect(await button(page,/^Baixar PDF,/).isDisabled()).toBe(true);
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
      if (save && width===1024) {
        await mkdir("build/qa",{recursive:true});
        await page.screenshot({path:"build/qa/volta-prova-1024.png",scale:"css"});
      }
      expect((await back.innerText()).trim()).toBe("Voltar à prova");
      const label = await back.evaluate(el => {
        const range = document.createRange();
        const lines = new Set<number>();
        for (const node of el.childNodes) {
          if (node.nodeType !== Node.TEXT_NODE || !node.textContent?.trim()) continue;
          range.selectNodeContents(node);
          for (const rect of range.getClientRects()) lines.add(Math.round(rect.top));
        }
        const box = el.getBoundingClientRect();
        return {lines:lines.size, fits:el.scrollWidth <= el.clientWidth && box.left >= 0 && box.right <= innerWidth};
      });
      expect(label, "O retorno à prova deve caber em uma linha").toEqual({lines:1, fits:true});
      if(!save) expect(await current(page)).toEqual(original);
      await page.keyboard.press("Enter");
      await panel.waitFor();
      expect(await block.inputValue()).toBe(scope==="isolado" ? "1" : "-1");
      expect(await part.inputValue()).toBe(original.score.parts[1]!.id);
      if (!save) await warning.waitFor();
    }
    await panel.getByText("Nenhum alerta na prova.",{exact:true}).waitFor();
    expect(await button(page,/^Baixar PDF,/).isEnabled()).toBe(true);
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

test("SM-57 · distinguir por toque os dois títulos com o mesmo símbolo ausente",()=>scene(async page=>{
  const original=createScore("Dueto 🧭","flute",4);
  const bars=original.score.parts[0]!.measures;
  original.layouts.breaks=[bars[0]!.id,bars[2]!.id];
  renameExercise(original,0,"Caminhos 🧭");
  await openStored(page,original);
  await button(page,"Exportar").first().tap();
  await button(page,"Ver prova").tap();
  const panel=dialog(page,"Exportar");
  const warnings=panel.getByRole("button",{name:/glifo U\+1F9ED/});
  await warnings.first().waitFor();
  expect(await warnings.count()).toBe(2);
  for (const [name,correction] of [["do exercício","Caminhos"],["da partitura","Dueto"]] as const) {
    const warning=warnings.filter({hasText:"Ir para o título "+name});
    expect(await warning.count()).toBe(1);
    await warning.tap();
    const editor=dialog(page,"Título "+name);
    await editor.getByRole("textbox").fill(correction);
    await button(page,"Confirmar").tap();
    await button(page,"Voltar à prova").tap();
    if(name==="do exercício") {
      await warnings.first().waitFor();
      expect(await warnings.count()).toBe(1);
      expect(await button(page,/^Baixar PDF,/).isDisabled()).toBe(true);
    }
  }
  await panel.getByText("Nenhum alerta na prova.",{exact:true}).waitFor();
  const [file]=await Promise.all([page.waitForEvent("download"),button(page,/^Baixar PDF,/).tap()]);
  expect(await file.failure()).toBeNull();
  const saved=await current(page);
  expect(saved.score.title).toBe("Dueto");
  expect(saved.layouts.blocks?.[0]?.title).toBe("Caminhos");
  expect(saved.score.revision).toBe(original.score.revision+2);
},true),45000);

for(const [width,isolated,individual,number,title] of [
  [720,true,true,1,"Título da partitura"],
  [768,false,true,2,"Título da partitura"],
  [1024,true,true,2,"Título do exercício"],
  [360,true,true,2,"Cabeçalho"],
  [1440,false,false,2,"Cabeçalho"],
] as const) {
  test("SM-57 · origem de "+title+" na página "+number+" em "+width+" px",()=>scene(async page=>{
    await page.setViewportSize({width,height:width===360?800:900});
    const bad="Caminhos 🧭";
    const original=createScore(title==="Título da partitura"?bad:"Estudos",["flute","clarinet"],4);
    const [first,second]=original.score.parts;
    original.layouts.breaks=[first!.measures[0]!.id,first!.measures[2]!.id];
    renameExercise(original,0,"Abertura");
    renameExercise(original,1,title==="Título do exercício"?bad:"");
    const line=individual?second!:first!;
    original.layouts.overrides=[
      individual?{heading:"Grade"}:{partId:second!.id,heading:"Clarinete"},
      {...(individual?{partId:line.id}:{}),pageBreaks:[line.measures[3]!.id],margin:14,
        ...(title==="Cabeçalho"?{heading:bad}:{})},
    ];
    await openStored(page,original);
    await enter(page,button(page,"Exportar"));
    const panel=dialog(page,"Exportar");
    const block=panel.getByLabel("Exercício da exportação");
    const part=panel.getByLabel("Escopo da exportação");
    if(isolated) {
      await tab(page,block);
      await page.keyboard.press("End");
    }
    if(individual) {
      await tab(page,part);
      await page.keyboard.press("End");
    }
    await enter(page,button(page,"Ver prova"));
    const warning=panel.getByRole("button",{name:/glifo U\+1F9ED/}).filter({hasText:"pág. "+number});
    await warning.waitFor();
    expect(await button(page,/^Baixar PDF,/).isDisabled()).toBe(true);
    expect(await warning.innerText()).toContain("Ir para o "+title.toLowerCase());
    await enter(page,warning);
    const field=dialog(page,title).getByRole("textbox",{name:title});
    await focus(field,"Editar a origem do texto da página "+number);
    expect(await field.inputValue()).toBe(bad);
    await page.keyboard.press("Control+a");
    await page.keyboard.type("Caminhos");
    if(title==="Cabeçalho") {
      expect(await field.getAttribute("maxlength")).toBe("120");
      await check(page,"cabecalho-"+width);
      await mkdir("build/qa",{recursive:true});
      await page.screenshot({path:"build/qa/cabecalho-"+width+".png",scale:"css"});
    }
    await page.keyboard.press("Enter");
    await focus(button(page,"Voltar à prova"),"Devolver o teclado à prova");
    await page.keyboard.press("Enter");
    await panel.getByText("Nenhum alerta na prova.",{exact:true}).waitFor();
    expect(await block.inputValue()).toBe(isolated?"1":"-1");
    expect(await part.inputValue()).toBe(individual?line.id:"");
    expect(await button(page,/^Baixar PDF,/).isEnabled()).toBe(true);
    const expected=structuredClone(original);
    expected.score.revision++;
    if(title==="Cabeçalho") expected.layouts.overrides![1]!.heading="Caminhos";
    else if(title==="Título da partitura") expected.score.title="Caminhos";
    else renameExercise(expected,1,"Caminhos");
    expect(await current(page)).toEqual(expected);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Control+z");
    expect(await current(page)).toEqual(original);
  }),45000);
}
