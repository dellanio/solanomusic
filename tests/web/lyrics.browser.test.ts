import { chromium, type Page } from "playwright-core";
import { expect, test } from "vitest";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import { mkdir } from "node:fs/promises";
import { parseProject } from "../../src/core/archive";
import { createScore, writeAt } from "../../src/web/music";

const chrome = () => chromium.launch(
  process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" },
);
async function fresh(page:Page, instrument:string, protocol = "file") {
  const project = createScore("Entre a luz e o vale", instrument, 2);
  const [a,b] = project.score.parts[0]!.measures.map(m=>m.voices[0]!);
  writeAt(a!,[0,1],[1,4],65);
  writeAt(a!,[1,2],[1,2],67);
  writeAt(b!,[0,1],[1,2],69);
  writeAt(b!,[1,2],[1,2],67);
  await page.addInitScript(p=>{
    const current = localStorage.getItem("solano:atual");
    const value = localStorage.getItem("solano:obra:"+p.score.id);
    Object.assign(window, { bootSample: {
      current: current === p.score.id,
      revision: value && JSON.parse(value).project.score.revision,
      protocol: location.protocol, origin: location.origin, size: localStorage.length,
    } });
    if (current) return;
    localStorage.setItem("solano:atual",p.score.id);
    localStorage.setItem("solano:obra:"+p.score.id, JSON.stringify({ project:p,updated:Date.now() }));
  },parseProject(project));
  page.setDefaultTimeout(5000);
  const path = resolve("dist/index.html");
  if (protocol === "file") await page.goto(pathToFileURL(path).href);
  else {
    const url = "https://estrofes.example.test/";
    await page.route("**/*", route => route.request().url() === url
      ? route.fulfill({ path, contentType:"text/html" }) : route.abort());
    await page.goto(url);
  }
  await page.locator(".staff svg [data-event-id]").first().waitFor({state:"attached"});
  expect((await current(page)).score.id).toBe(project.score.id);
  return project;
}
async function open(page:Page,name:string) {
  await page.keyboard.press("Control+k");
  const palette = page.locator('[data-palette="primary"]');
  await palette.locator("input").first().fill(name);
  await palette.getByRole("button",{name,exact:true}).first().click();
  await page.locator("dialog[open]").waitFor();
}
async function confirm(page:Page) {
  await page.getByRole("button",{name:"Confirmar",exact:true}).click();
  await page.locator("dialog[open]").waitFor({state:"hidden"});
}
async function current(page:Page) {
  return parseProject(await page.evaluate(()=>{
    const key = "solano:obra:"+localStorage.getItem("solano:atual");
    return JSON.parse(localStorage.getItem(key)!).project;
  }));
}
async function saved(page:Page,id:string,revision:number) {
  await page.waitForFunction(({id,revision})=>{
    if (localStorage.getItem("solano:atual")!==id) return false;
    const raw=localStorage.getItem("solano:obra:"+id);
    if (!raw) return false;
    const score=JSON.parse(raw).project?.score;
    return score?.id===id && score?.revision===revision;
  },{id,revision});
}
async function screen(page:Page, name:string) {
  await mkdir("build/qa",{recursive:true});
  await page.evaluate(()=>document.fonts.ready.then(()=>undefined));
  const dialog=page.locator("dialog[open]");
  expect(await dialog.evaluate(d=>d.scrollWidth<=d.clientWidth+1)).toBe(true);
  await dialog.evaluate(d=>d.scrollTop=0);
  await page.screenshot({path:"build/qa/"+name+".png",animations:"disabled"});
}

test.each(["file","https"].flatMap(protocol =>
  Array.from({ length: 4 }, (_, n) => ({ protocol, sample: n+1 })),
))("SM-18 colagem, sobras e duas estrofes persistem na voz de origem a 360 pixels ($protocol, $sample)", async({protocol,sample})=>{
  const browser = await chrome();
  const page = await browser.newPage({viewport:{width:360,height:800}});
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  try {
    const source = await fresh(page,"voice",protocol);
    const notes = source.score.parts[0]!.measures.flatMap(m=>m.voices[0]!.events).filter(e=>e.kind==="note");
    await open(page,"Letra");
    const box=page.locator("dialog");
    await box.locator('[name="language"]').fill("pt-BR");
    const text=box.locator('textarea[name="value"]');
    await text.fill("Vem~o lu-ar _ mais");
    expect(await box.innerText()).toMatch(/excedente|sobra/i);
    expect((await current(page)).score.revision).toBe(0);
    await text.fill("Vem~o lu-ar _");
    expect(await box.innerText()).toContain("Vem‿o");
    await screen(page,"letra-360");
    await confirm(page);
    await saved(page,source.score.id,1);
    await open(page,"Letra");
    await text.fill("Vai~o");
    await box.locator('[name="verse"]').fill("2");
    await box.locator('[name="language"]').fill("it");
    await text.fill("Tut-to qui _");
    expect(await box.innerText()).toContain("também grava a estrofe 1");
    await confirm(page);
    await saved(page,source.score.id,2);
    const before=await current(page);
    await page.reload();
    await page.locator(".staff svg").first().waitFor({state:"attached"});
    const trace=await page.evaluate(() => {
      const id=localStorage.getItem("solano:atual");
      const saved=localStorage.getItem("solano:obra:"+id);
      return {
        boot: (window as Window & { bootSample?: unknown }).bootSample,
        revision: saved && JSON.parse(saved).project.score.revision,
        staff: document.querySelectorAll(".staff svg").length,
        verses: document.querySelectorAll(".staff svg [data-verse-number]").length,
        title: document.querySelector(".piece")?.textContent,
        fonts: document.fonts.status,
      };
    });
    console.log("SM-18",JSON.stringify({ sample, expected:before.score.revision, ...trace, errors }));
    expect(trace.boot).toMatchObject({current:true,revision:2});
    expect(await current(page)).toEqual(before);
    await page.locator(".staff svg [data-verse-number]").first().waitFor({state:"attached"});
    const restored=await current(page);
    expect(restored.score.revision).toBe(2);
    const measures=restored.score.parts[0]!.measures;
    expect(measures[0]!.voices[0]).toMatchObject({lyricLanguages:["pt-BR","it"]});
    const after=measures.flatMap(m=>m.voices[0]!.events).filter(e=>e.kind==="note");
    expect(after.map(n=>n.id)).toEqual(notes.map(n=>n.id));
    expect(after.map(n=>n.lyrics)).toEqual([["Vai‿o","Tut-"],["lu-","to"],["ar","qui"],["_","_"]]);
    const svg=page.locator(".staff svg");
    expect(await svg.locator("[data-verse-number]").allTextContents()).toEqual(expect.arrayContaining(["1.","2."]));
    expect(await svg.locator("[data-melisma]").count()).toBeGreaterThanOrEqual(2);
    expect(await svg.locator("text").allTextContents()).not.toContain("_");
    // A partitura é conferida sem a bandeja, como após o gesto de recolher.
    const close=page.getByRole("button",{name:"Fechar paleta",exact:true});
    if(await close.first().isVisible()) await close.first().click();
    await svg.first().scrollIntoViewIfNeeded();
    const visible=await svg.first().evaluate(el=>{
      const rect=el.getBoundingClientRect();
      const space=el.closest(".workspace")!.getBoundingClientRect();
      return rect.top>=space.top-1 && rect.bottom<=space.bottom+1;
    });
    expect(visible).toBe(true);
    await page.screenshot({path:"build/qa/estrofes-360.png",animations:"disabled"});
    expect(errors).toEqual([]);
  } finally { await browser.close(); }
},45000);

test("SM-19 a caixa avisa sobre texto livre e conserva a pestana depois de transpor",async()=>{
  const browser = await chrome();
  const page = await browser.newPage({viewport:{width:1440,height:960}});
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  try {
    const source=await fresh(page,"guitar");
    await open(page,"Cifra");
    const box=page.locator("dialog");
    const field=(name:string)=>box.locator('[name="'+name+'"]');
    await field("value").fill("Entrada livre");
    expect(await box.innerText()).toMatch(/texto livre/i);
    await field("value").fill("Bm/F#");
    expect(await box.innerText()).toMatch(/baixo/i);
    await field("diagram").check();
    await field("firstFret").fill("1");
    const frets=[2,3,4,4,2,2], fingers=[1,2,4,3,1,1];
    for(const [index,fret] of frets.entries()) {
      await field("fret"+(index+1)).fill(String(fret));
      await field("finger"+(index+1)).fill(String(fingers[index]));
    }
    await field("barre").check();
    for (const [key,value] of Object.entries({barreFrom:1,barreTo:6,barreFret:2,barreFinger:1})) {
      await field(key).fill(String(value));
    }
    await box.getByRole("img",{name:/pestana/i}).waitFor();
    await screen(page,"cifra-1440");
    await confirm(page);
    const diagram=page.locator(".staff svg [data-chord-diagram]");
    await saved(page,source.score.id,1);
    await diagram.first().waitFor({state:"attached"});
    expect(await diagram.count()).toBe(1);
    expect(await diagram.getAttribute("aria-label")).toMatch(/pestana/i);
    expect(await diagram.locator("circle").count()).toBeGreaterThanOrEqual(6);
    await page.screenshot({path:"build/qa/diagrama-1440.png",animations:"disabled"});
    await open(page,"Transpor");
    await field("value").fill("2");
    await confirm(page);
    await saved(page,source.score.id,2);
    const note=(await current(page)).score.parts[0]!.measures[0]!.voices[0]!.events[0]!;
    expect(note).toMatchObject({ chord:"C#m/G#", chordReview:{original:"Bm/F#",semitones:2,reason:"diagram"},
      diagram:{frets,fingers,barre:{from:1,to:6,fret:2,finger:1}} });
    await open(page,"Cifra");
    expect(await box.innerText()).toMatch(/revis/i);
    await page.keyboard.press("Escape");
    expect(errors).toEqual([]);
  } finally { await browser.close(); }
},45000);
