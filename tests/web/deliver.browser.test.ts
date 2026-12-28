import { chromium } from "playwright-core";
import { expect,test } from "vitest";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
import {mkdir, readFile,writeFile} from "node:fs/promises";
import {PDFDocument} from "pdf-lib";
import {readXml} from "../../src/workers/import/xml";

test("I06 o PDF direto tem as páginas e o papel da prova, sem cursor ou controles",async()=>{
  const browser=await chromium.launch(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:"chrome"});
  const page=await browser.newPage({viewport:{width:1440,height:960}});
  const errors:string[]=[];
  page.on("pageerror",e=>errors.push(e.message));
  page.setDefaultTimeout(5500);
  const click=(name:string)=>page.getByRole("button",{name,exact:true}).first().click();
  try {
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    await page.locator(".staff svg").first().waitFor();
    console.log("SM_GLYPH",await page.locator(".staff svg").first().evaluate(svg=>JSON.stringify({
      tags:[...new Set(Array.from(svg.querySelectorAll("*"),el=>el.tagName))],
      texts:Array.from(svg.querySelectorAll("text")).slice(0,4).map(el=>[el.outerHTML.slice(0,140),getComputedStyle(el).fontFamily,getComputedStyle(el).fontSize]),
      path:svg.querySelector("path")?.outerHTML.slice(0,260),
    })));
    await click("Exportar");
    expect(await page.getByRole("button",{name:"Baixar PDF",exact:true}).count()).toBe(1);
    const [pdf]=await Promise.all([page.waitForEvent("download",{timeout:25000}),click("Baixar PDF")]);
    const bytes=await readFile(await pdf.path());
    const doc=await PDFDocument.load(bytes);
    expect(doc.getPageCount()).toBe(1);
    expect(doc.getPage(0).getWidth()).toBeCloseTo(595,0);
    expect(doc.getPage(0).getHeight()).toBeCloseTo(842,0);
    expect(pdf.suggestedFilename()).toMatch(/grade.*r0\.pdf$/i);
    await mkdir("build/qa",{recursive:true});
    await writeFile("build/qa/folha.pdf",bytes);
    await click("Nova partitura");
    await page.locator('select[name=instrument]').selectOption("duet");
    await click("Criar partitura");
    await page.locator(".system").first().getByRole("button",{name:/Selecionar Clarinete/}).click();
    await page.keyboard.press("d");
    await page.keyboard.press("Enter");
    await click("Exportar");
    const [xml]=await Promise.all([page.waitForEvent("download"),click("Baixar MusicXML")]);
    const parsed=readXml(await readFile(await xml.path()));
    expect(parsed.project.score.parts).toHaveLength(2);
    expect(parsed.report.result.notes).toBe(1);
    await click("Exportar");
    await page.getByLabel(/Aceitar.*síntese/).check();
    const [mp3]=await Promise.all([page.waitForEvent("download",{timeout:30000}),click("Baixar MP3")]);
    const signal=await readFile(await mp3.path());
    expect(signal[0]).toBe(255);
    expect(signal.byteLength).toBeGreaterThan(100000);
    expect(errors).toEqual([]);
  } finally {await browser.close();}
},90000);
