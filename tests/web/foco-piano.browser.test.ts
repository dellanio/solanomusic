import { expect,test } from "vitest";
import { createScore,writeAt } from "../../src/web/music";
import { button,current,dialog,enter,focus,scene,tab } from "./accessible";
import { openStored } from "./stored-project";

for(const down of [true,false]) {
  const hand=down?"direita":"esquerda";
  test("SM-57 · Enter conserva a nota da mão "+hand+" quando ela aparece na outra pauta",()=>scene(async page=>{
    await page.setViewportSize({width:1440,height:960});
    const p=createScore("Leitura do piano","piano",1);
    const upper=p.score.parts[0]!,lower=upper.staves![0]!;
    const right=upper.measures[0]!.voices[0]!,left=lower.measures[0]!.voices[0]!;
    const high=writeAt(right,[0,1],[1,4],60);
    const low=writeAt(left,[0,1],[1,4],43);
    const moved=down?high:low,other=down?low:high;
    const note=(down?right:left).events[0]!;
    if(note.kind!=="note") throw new Error("Falta a nota de origem.");
    note.crossStaff=true;
    await openStored(page,p);
    const line=(id:string)=>page.locator('[data-staff="'+id+'"] .staff');
    const home=line(down?upper.id:lower.id);
    const target=line(down?lower.id:upper.id);
    const head=(id:string)=>'[data-event-id="'+id+'"]';
    await target.locator(head(moved)).waitFor();
    expect(await target.locator(head(other)).count()).toBe(1);
    expect(await home.locator(head(moved)).count()).toBe(0);

    const reader=dialog(page,"Eventos e propriedades");
    await enter(page,button(page,"Eventos e propriedades"));
    const part=reader.getByRole("combobox",{name:"Pauta para leitura"});
    await tab(page,part);
    await page.keyboard.press(down?"Home":"End");
    await enter(page,button(page,"Ir para este evento"));
    await reader.waitFor({state:"hidden"});
    await page.keyboard.press("ArrowRight");
    await focus(home,"A pausa seguinte permanece na pauta de origem");
    await page.keyboard.press("ArrowLeft");
    await focus(target,"O foco acompanha a cabeça transferida");
    await page.keyboard.press("Enter");
    const info=reader.getByRole("region",{name:"Evento em foco"});
    const text=await info.innerText();
    expect(text).toContain("Piano · mão "+hand);
    expect(text).toContain(down?"Dó4":"Sol2");
    expect(text).toContain("Na outra pauta do piano");
    await page.keyboard.press("Escape");
    await reader.waitFor({state:"hidden"});
    await focus(target,"Cancelar conserva a seleção na pauta de destino");
    expect(await current(page)).toEqual(p);

    await page.keyboard.press("ArrowUp");
    const expected=structuredClone(p);
    const original=expected.score.parts[0]!;
    const changed=(down?original:original.staves![0]!).measures[0]!.voices[0]!.events[0]!;
    if(changed.kind!=="note"||changed.id!==moved) throw new Error("A nota mudou de identidade.");
    changed.midi++;
    expected.score.revision++;
    expect(await current(page)).toEqual(expected);
    await page.keyboard.press("Control+z");
    expect(await current(page)).toEqual(p);

    // Uma pausa artificial alinha a pauta de destino com a mão de origem.
    // Tab até a outra pauta no tempo 2 deve permitir ler a mão ali escrita.
    await page.keyboard.press("ArrowRight");
    await tab(page,target);
    await page.keyboard.press("Enter");
    expect(await info.innerText()).toContain("Piano · mão "+(down?"esquerda":"direita"));
    expect(await current(page)).toEqual(p);
  }),40000);
}
