import { chromium } from "playwright-core";
import { expect, test } from "vitest";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

test("Studio revisa uma cópia sem transferir a gravação para a biblioteca", async () => {
  const browser = await chromium.launch(process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : { channel: "chrome" });
  try {
    const page = await browser.newPage({viewport:{width:1440,height:900}});
    page.setDefaultTimeout(10000);
    const errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.on("dialog",d=>void d.accept());
    await page.goto(pathToFileURL(resolve("dist/index.html")).href);
    await page.locator(".staff svg").first().waitFor();
    const current=()=>page.evaluate(()=>localStorage.getItem("solano:atual"));
    const original=await current();
    await page.getByRole("button",{name:"Abrir biblioteca",exact:true}).first().click();
    await page.locator("dialog").getByText("Studio 2 · Transcrever MP3").click();
    const frame=page.frameLocator(".studio-window iframe");
    await frame.locator(".abcjs-note").first().waitFor();
    await frame.getByRole("button",{name:/Mover 16 notas/}).click();
    await frame.getByRole("button",{name:"Grade geral"}).click();
    await page.getByRole("button",{name:"Revisar no editor"}).click();
    await page.getByRole("region",{name:"Prévia da importação"}).waitFor();
    expect(await current()).toEqual(original);
    await page.getByRole("button",{name:"Abrir cópia"}).click();
    await page.waitForFunction(id=>localStorage.getItem("solano:atual")!==id,original);
    const data=await page.evaluate(()=>localStorage.getItem("solano:obra:"+localStorage.getItem("solano:atual")));
    expect(JSON.parse(data!).project.score.parts).toHaveLength(4);
    expect(data!.length).toBeLessThan(500000);
    expect(errors).toEqual([]);
  } finally {await browser.close()}
},45000);
