import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, test } from "vitest";

const f=(path:string)=>readFileSync(path,"utf8").trim();
const entries=f("tools/documentacao/tarefas.txt").split(/\r?\n/).filter(line=>/^\d\d\|/.test(line));
const body=f("docs/qa/progresso.md");
const sections=body.split(/(?=^## \d\d · )/m);
const header=sections.shift()!;
const statuses=["PENDENTE","EM EXECUÇÃO","IMPLEMENTADA","EM VALIDAÇÃO","CONCLUÍDA","BLOQUEADA"];

test("SM-63 acompanha as 64 tarefas aprovadas sem omitir dependências ou alterar o aceite",()=>{
  expect(entries).toHaveLength(64);
  expect(sections).toHaveLength(entries.length);
  const counts=new Map<string,number>();
  for(const [i,line] of entries.entries()){
    const [id,title,deps,,,action,expected]=line.split("|");
    const block=sections[i]!;
    expect(id).toBe(String(i+1).padStart(2,"0"));
    expect(block.startsWith("## "+id+" · "+title+"\n")).toBe(true);
    expect(block).toContain(" · Dependências "+deps+"\n");
    expect(block).toContain("**Aceite** — "+action+" "+expected);
    const status=/^\*\*(.+?)\*\* · Dependências /m.exec(block)?.[1]!;
    expect(statuses).toContain(status);
    counts.set(status,(counts.get(status)??0)+1);
    for (const label of ["Testes","Resultado","Evidências, commit e PR","Pendências","Próxima ação"]) {
      const row=block.split("\n").find(s=>s.startsWith("- **"+label+"** — "));
      expect(row?.split(" — ")[1]?.trim().length,label+" de "+id).toBeGreaterThan(4);
    }
  }
  for (const [state,count] of counts) expect(header).toContain(state+" "+count);
});

test("SM-63 cada etapa tem evidência consultável, revisão exata e pedido de revisão",()=>{
  for (const block of sections) {
    const label=block.split("\n")[0];
    expect.soft(block,label).toMatch(/github\.com\/dellanio\/solanomusic\/commit\/[0-9a-f]{40}\)/);
    expect.soft(block,label).toMatch(/github\.com\/dellanio\/solanomusic\/pull\/[1-9]\d*\)/);
    const local=/\[Registro\]\(([^)]+)\)/.exec(block)?.[1];
    expect.soft(Boolean(local || /github\.com\/dellanio\/solanomusic\/actions\/runs\/\d+/.test(block)),label).toBe(true);
    if(local) {
      const path=resolve("docs/qa",local);
      expect(path.startsWith(resolve("docs")+"/")).toBe(true);
      expect(readFileSync(path).length).toBeGreaterThan(0);
    }
  }
});

test("SM-63 o plano de fechamento cobre todas as tarefas ainda abertas", () => {
  const plan = f("docs/qa/fechamento.md");
  for (const section of sections) {
    if (!/^\*\*(BLOQUEADA|EM VALIDAÇÃO)\*\*/m.test(section)) continue;
    const id = /^## (\d{2}) ·/.exec(section)![1];
    expect(plan).toContain("SM-" + id);
  }
  for (const [, link] of plan.matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g)) {
    if (link!.startsWith("https://")) continue;
    expect(readFileSync(resolve("docs/qa",link!)).length).toBeGreaterThan(0);
  }
});

test("SM-64 o plano publicado e a matriz de execução incluem o adendo e as dez fases", () => {
  const plan = f("docs/solanomusic-plano.md");
  const phases = f("docs/qa/execucao-autonoma.md");
  expect([...plan.matchAll(/^### (\d\d) · (.+)$/gm)].map(([, id, name]) => [id, name]))
    .toEqual(entries.map(line => line.split("|").slice(0, 2)));
  expect([...phases.matchAll(/^\| (\d+) · /gm)].map(([, id]) => Number(id)))
    .toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  expect([...phases.matchAll(/^\| 64\.(\d+) · /gm)].map(([, id]) => Number(id)))
    .toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
});
