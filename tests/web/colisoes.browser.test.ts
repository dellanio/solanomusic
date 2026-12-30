import { mkdir,readFile,writeFile } from "node:fs/promises";
import { expect,test } from "vitest";
import { createScore,writeAt } from "../../src/web/music";
import { openStored } from "./stored-project";
import { button,current,dialog,scene } from "./accessible";
import type { Page } from "playwright-core";

async function twoVoices(page:Page,adjusted:boolean) {
  const p=createScore("Duas vozes","flute",2);
  const part=p.score.parts[0]!;
  const bar=part.measures[1]!;
  bar.startNumber=35;
  const ids=[0,1].map((i)=>{
    const v=bar.voices[i]!;
    const id=writeAt(v,[0,1],[1,1],i===0?60:64);
    v.events[0]!.text=i===0?"Suave":"Ligado";
    return id;
  });
  if(adjusted) p.layouts.overrides=[{positions:ids.map(eventId=>({
    eventId,feature:"text",side:"above",visible:true,dx:0,dy:0,
  }))}];
  await openStored(page,p);
  await button(page,"Exportar").first().click();
  await button(page,"Ver prova").click();
  const proof=page.getByRole("region",{name:"Prova de impressão"});
  await proof.locator('[data-annotation="text"]').first().waitFor();
  const boxes=await proof.locator('[data-annotation="text"]').evaluateAll(nodes=>nodes.map(el=>{
    const b=el.getBoundingClientRect();
    return {top:b.top,bottom:b.bottom};
  }));
  expect(boxes.length).toBe(2);
  const gap=Math.max(boxes[0]!.top,boxes[1]!.top)-Math.min(boxes[0]!.bottom,boxes[1]!.bottom);
  return {gap,p,proof};
}

test("SM-52 · separa duas indicações automáticas no mesmo tempo em vozes diferentes",()=>scene(async page=>{
  const {gap,p}=await twoVoices(page,false);
  expect(gap).toBeGreaterThanOrEqual(0);
  await dialog(page,"Exportar").getByText("Nenhum alerta na prova.",{exact:true}).waitFor();
  expect(await current(page)).toEqual(p);
}),30000);

test("SM-52 · a colocação explícita é preservada e a colisão usa o número impresso",()=>scene(async page=>{
  const {gap,p}=await twoVoices(page,true);
  expect(gap).toBeLessThan(0);
  const problem=dialog(page,"Exportar").getByRole("button",{name:/Colisão de indicações/});
  await problem.first().waitFor();
  expect(await problem.first().innerText()).toMatch(/compasso 35/);
  await problem.first().click();
  expect(await button(page,/^Ir para compasso e tempo/).innerText()).toMatch(/Compasso 35/);
  expect(await current(page)).toEqual(p);
}),30000);

test("SM-52 · aponta o título cortado e libera o PDF após a correção",()=>scene(async page=>{
  const p=createScore("W".repeat(78),"flute",1);
  await openStored(page,p);
  // O título normalmente quebra em várias linhas. Este controle negativo
  // força o efeito de uma regra de impressão que impede a quebra.
  await page.addStyleTag({content:".paper.proof .piece{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}"});
  await button(page,"Exportar").first().click();
  await button(page,"Ver prova").click();
  const panel=dialog(page,"Exportar");
  const issue=panel.getByRole("button",{name:/texto cortado/i});
  await issue.first().waitFor();
  expect(await button(page,/^Baixar PDF,/).isDisabled()).toBe(true);
  await issue.first().click();
  const field=dialog(page,"Título da partitura").locator('[name="value"]');
  await field.fill("Teste de título");
  await field.press("Enter");
  await button(page,"Voltar à prova").click();
  await panel.getByText("Nenhum alerta na prova.",{exact:true}).waitFor();
  expect(await button(page,/^Baixar PDF,/).isEnabled()).toBe(true);
  const [file]=await Promise.all([page.waitForEvent("download"),button(page,/^Baixar PDF,/).click()]);
  expect(await file.failure()).toBeNull();
}),30000);

test("SM-52 · avisa quando a sílaba só cabe com forte condensação e conserva a largura no vetor",()=>scene(async page=>{
  await page.setViewportSize({width:1440,height:980});
  const p=createScore("Densidade controlada","flute",4);
  const bar=p.score.parts[0]!.measures[0]!;
  const v=bar.voices[0]!;
  const id=writeAt(v,[0,1],[1,4],64);
  writeAt(v,[1,4],[1,4],65);
  Object.assign(v.events[0]!,{lyrics:["repetidamente"]});
  Object.assign(v.events[1]!,{lyrics:["lá"]});
  await openStored(page,p);
  await button(page,"Exportar").first().click();
  await button(page,"Ver prova").click();
  const panel=dialog(page,"Exportar");
  const word=panel.locator('[data-syllable="'+id+'"]');
  await word.waitFor();
  expect(await word.getAttribute("textLength")).not.toBeNull();
  await panel.getByRole("button",{name:/texto muito comprimido/i}).first().waitFor();
  const scale=Number(await word.getAttribute("data-stretch"));
  expect(scale).toBeGreaterThan(0);
  expect(scale).toBeLessThan(0.7);
  await button(page,"Aceitar avisos desta vista").click();
  const [file]=await Promise.all([page.waitForEvent("download"),button(page,/^Baixar PDF,/).click()]);
  await mkdir("build/qa",{recursive:true});
  await writeFile("build/qa/condensacao.pdf",await readFile(await file.path()));
}),30000);
test("SM-52 · gerar direto também detecta o título cortado dentro dos limites do papel",()=>scene(async page=>{
  const p=createScore("Leitura em grupo","flute",1);
  await openStored(page,p);
  // Regra de prova que oculta parte de um título curto sem sair do papel.
  await page.addStyleTag({content:".paper.proof .piece{white-space:nowrap;overflow:hidden;max-width:52px}"});
  const downloads:string[]=[];
  page.on("download",file=>downloads.push(file.suggestedFilename()));
  await button(page,"Exportar").first().click();
  await button(page,/^Baixar PDF,/).click();
  await button(page,"Exportar").first().click();
  const receipt=dialog(page,"Exportar").getByRole("region",{name:"Última exportação"});
  await receipt.getByText(/Falha ao gerar|Pronto ·/).waitFor();
  expect(await receipt.innerText()).toMatch(/texto cortado/i);
  expect(downloads).toEqual([]);
}),30000);
