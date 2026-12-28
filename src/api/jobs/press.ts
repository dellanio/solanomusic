import { readFile, mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { chromium, type Browser } from "playwright-core";
import { freezeExport } from "../../workers/export/frozen";
import { validateScope, type ExportRequest, type Rendered } from "./contracts";
import type { Project } from "../../core/archive";

const origin="https://prova.solano.invalid/";
const policy="default-src 'none'; script-src 'unsafe-inline' blob: data:; worker-src blob: data:; "+
  "style-src 'unsafe-inline'; font-src data:; img-src data:; base-uri 'none'; form-action 'none'";

/** Uma origem fechada, sem conta ou acesso HTTP, recebe apenas a revisão já autorizada pela fila. */
export async function printRevision(project:Project,request:ExportRequest,signal:AbortSignal):Promise<Rendered> {
  signal.throwIfAborted();
  if(request.format!=="pdf" || request.scoreId!==project.score.id) throw new Error("Pedido de impressão incompatível.");
  validateScope(project,request);
  const ids=request.parts;
  const frozen=freezeExport(project,{
    format:"pdf",
    ...(ids.length===1?{partId:ids[0]!}:{}),
    ...(ids.length>1?{allParts:true}:{}),
  },request.revisionId,request.operationId);
  if (request.options.view) frozen.project.layouts.view=request.options.view;
  const html=await readFile(new URL("../../../build/press/index.html",import.meta.url),"utf8");
  const home=await mkdtemp(join(tmpdir(),"solano-impressao-"));
  let browser:Browser|undefined;
  const cancel=()=>{ void browser?.close().catch(()=>{}); };
  signal.addEventListener("abort",cancel,{once:true});
  try {
    signal.throwIfAborted();
    browser=await chromium.launch({
      ...(process.env.CHROME_PATH?{executablePath:process.env.CHROME_PATH}:{channel:"chrome"}),
      headless:true, chromiumSandbox:true, timeout:30000,
      env:{HOME:home,LANG:"C.UTF-8",XDG_CACHE_HOME:home,XDG_CONFIG_HOME:home},
    });
    signal.throwIfAborted();
    const context=await browser.newContext({
      acceptDownloads:false,permissions:[],serviceWorkers:"block",locale:"pt-BR",
      viewport:{width:1440,height:1080}, offline:true,
    });
    const page=await context.newPage();
    await context.route("**/*",async route=>{
      const req=route.request();
      if(req.url()===origin && req.isNavigationRequest() && req.frame()===page.mainFrame()) {
        await route.fulfill({contentType:"text/html; charset=utf-8",body:html,
          headers:{"Content-Security-Policy":policy,"Cache-Control":"no-store"}});
      } else await route.abort();
    });
    await page.goto(origin);
    await page.waitForFunction(()=>typeof window.solanoPrint==="function",null,{timeout:12000});
    signal.throwIfAborted();
    // A pilha remota pode apontar para a raiz da origem isolada. Transmitir só a
    // mensagem impede que o leitor de mapas tente abrir essa pasta como fonte.
    const result=await page.evaluate(async command=>{
      try { return {ok:true, file:await window.solanoPrint(command)} as const; }
      catch (error) {
        return {ok:false, message:error instanceof Error ? error.message : "Falha ao compor o PDF."} as const;
      }
    },{frozen,ids});
    signal.throwIfAborted();
    if (!result.ok) throw new Error(result.message);
    const {content,...info}=result.file;
    return {...info,bytes:Buffer.from(content,"base64")};
  } finally {
    signal.removeEventListener("abort",cancel);
    await browser?.close().catch(()=>{});
    await rm(home,{recursive:true,force:true});
  }
}
