import { randomUUID } from "node:crypto";
import { mkdir, readFile } from "node:fs/promises";
import type { Page } from "playwright-core";
import { afterAll, beforeAll, describe, expect, onTestFinished, test } from "vitest";
import { parseProject, readProject, writeProject } from "../../src/core/archive";
import { createScore } from "../../src/web/music";
import { startLocal } from "./continuity/environment";

const dialog = (page: Page) => page.locator("dialog");
const button = (page: Page, name: string | RegExp) => page.getByRole("button", { name, exact: true });
const action = (page: Page, name: string | RegExp) => dialog(page).getByRole("button", { name, exact: true });
const revision = (page: Page, n: number) => page.locator(".cloud-trigger").getByText("Rev. " + n, { exact: true }).waitFor();

async function login(page: Page, id: string, personal = true) {
  await page.evaluate(sub => sessionStorage.setItem("solano-teste", sub), id);
  await button(page, /^Conta e sincronização/).click();
  await dialog(page).getByRole("checkbox", { name: /Este aparelho é pessoal/ }).setChecked(personal);
  const network: string[] = [];
  page.on("requestfailed", r => {
    if (r.url().includes("/identitytoolkit.googleapis.com/"))
      network.push(r.failure()?.errorText?.match(/ERR_[A-Z_]+/)?.[0] ?? "rejeição local");
  });
  page.on("response", r => {
    if (r.url().includes("/identitytoolkit.googleapis.com/")) network.push("HTTP " + r.status());
  });
  await action(page, "Entrar com Google").click();
  const library = dialog(page).getByText("Salvas na conta");
  await library.or(dialog(page).getByRole("alert")).first().waitFor();
  if (!await library.isVisible()) {
    const stage = await page.evaluate(() => sessionStorage.getItem("solano-auth-local"));
    throw new Error("Falha no Auth de controle durante " + (stage ?? "a inicialização") + " · " +
      (network.join(", ") || "sem resposta local"));
  }
  await action(page, "Conta").click();
  await dialog(page).getByText(id + "@example.test", { exact: true }).waitFor();
  await action(page, "Biblioteca").click();
}

async function enterPitch(page: Page, key: string) {
  await page.bringToFront();
  await page.keyboard.press(key);
  const written = Number(await dialog(page).getByLabel("Altura", { exact: true }).inputValue());
  await action(page, "Confirmar").click();
  return written;
}

async function rename(page: Page, title: string) {
  await button(page, /^Renomear partitura/).click();
  await dialog(page).locator("input[name=value]").fill(title);
  await action(page, "Confirmar").click();
  await dialog(page).waitFor({ state: "hidden" });
}

async function download(page: Page) {
  await button(page, /^Conta e sincronização/).click();
  const [file] = await Promise.all([
    page.waitForEvent("download"), action(page, "Baixar projeto editável").click(),
  ]);
  expect(file.suggestedFilename()).toMatch(/\.solano$/);
  const bytes = await readFile(await file.path());
  const opened = await readProject(bytes);
  if (opened.status !== "ok") throw new Error("A cópia não é editável.");
  await action(page, "Fechar").click();
  return { bytes, project: opened.project };
}

async function importCopy(page: Page, bytes: Uint8Array) {
  await page.locator("input[type=file]").setInputFiles({
    name: "aula.solano", mimeType: "application/octet-stream", buffer: Buffer.from(bytes),
  });
}

function study() {
  const project = createScore("Cordas ligadas", "guitar", 3);
  const measures = project.score.parts[0]!.measures;
  project.layouts.breaks.push(measures[2]!.id);
  project.layouts.overrides = [{
    systemBreaks: [measures[1]!.id], pageBreaks: [measures[2]!.id], showTab: true,
  }];
  for (const [i, measure] of measures.entries()) {
    measure.voices[0]!.events = [{
      kind: "note", id: randomUUID(), start: [0, 1], duration: [1, 1],
      midi: 64, tab: { string: 1, fret: 0 }, extra: [59], extraTabs: [{ string: 2, fret: 0 }],
      ...(i === 0 ? { marks: ["tie"] } : {}),
    }];
    measure.voices[1]!.events = [{
      kind: "note", id: randomUUID(), start: [0, 1], duration: [1, 1],
      midi: 40, tab: { string: 6, fret: 0 }, ...(i === 0 ? { marks: ["slur"] } : {}),
    }];
  }
  return parseProject(project);
}

const emulators = process.env.FIREBASE_AUTH_EMULATOR_HOST && process.env.FIRESTORE_EMULATOR_HOST;
describe.runIf(emulators)("Continuidade entre aparelhos em rede local", () => {
  let local: Awaited<ReturnType<typeof startLocal>>;
  beforeAll(async () => { local = await startLocal(); }, 90000);
  afterAll(async () => { await local?.close(); }, 30000);

  async function newDevice() {
    const client = await local.device();
    onTestFinished(async () => {
      await client.context.close();
      expect(client.errors).toEqual([]);
    });
    return client;
  }

  async function create(page: Page, title: string) {
    await action(page, "Nova partitura").click();
    await dialog(page).locator("input[name=title]").fill(title);
    const [r] = await Promise.all([
      page.waitForResponse(r => r.url().startsWith(local.api + "/scores/") &&
        r.url().endsWith("/revisions") && r.request().method() === "POST"),
      action(page, "Criar partitura").click(),
    ]);
    expect(r.status()).toBe(200);
    await revision(page, 1);
    return new URL(r.url()).pathname.split("/")[2]!;
  }

  test("SM-64 salva uma vez, atualiza após reconectar e preserva a cópia em conflito", async () => {
    const owner = randomUUID();
    const device = await newDevice();
    const page = await device.open();
    await login(page, owner);
    const id = await create(page, "Estudo de flauta");
    const { account } = await local.check(owner);
    const openDrive = async () => {
      await button(page, "Minhas partituras, SolanoMusic").click();
      await action(page, "Drive").click();
    };
    await openDrive();
    const connect = action(page, "Conectar Google Drive");
    await connect.click();
    await dialog(page).getByText(/Autorização do Drive cancelada/).waitFor();
    await connect.click();
    const panel = dialog(page).getByRole("region", {name:"Sincronização automática"});
    const enable = panel.getByRole("checkbox", {name:"Salvar automaticamente no Drive"});
    await enable.waitFor();
    expect(await enable.isChecked()).toBe(false);
    expect(await page.evaluate(() => window.driveTest.saved)).toEqual({});
    await enable.check();
    const saved = panel.getByText("Salvo no Google Drive", {exact:true});
    await saved.waitFor();
    await panel.getByText(/Última confirmação · r1/).waitFor();
    const first = await page.evaluate(() => window.driveTest);
    const fileId = Object.keys(first.saved)[0]!;
    expect(first.actions.filter(step=>step.startsWith("auto "))).toEqual(["auto POST"]);
    expect(first.actions.filter(step=>step.startsWith("pasta "))).toEqual(["pasta SolanoMusic", "pasta Minhas partituras"]);
    expect(await readProject(new Uint8Array(first.saved[fileId]!))).toEqual({status:"ok",project:(await account.read(id)).project});

    await mkdir("build/qa", {recursive:true});
    for (const [width, height] of [[360,800],[390,844],[768,1024],[1024,768],[1366,768],[1440,900],[1920,1080]] as const) {
      await page.setViewportSize({width, height});
      await page.evaluate(() => document.fonts.ready.then(() => true));
      await panel.evaluate(el => el.scrollIntoView({block:"center", behavior:"instant"}));
      expect(await panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      await page.screenshot({
        path:"build/qa/sm64-" + width + ".png", animations:"disabled", caret:"hide",
        style:".drive-account bdi { visibility: hidden !important }",
      });
    }
    await page.setViewportSize({width:1440,height:900});
    await action(page, "Fechar").click();
    await device.setOffline(true);
    await page.waitForFunction(() => !navigator.onLine);
    await rename(page, "Estudo sem rede");
    await page.locator(".cloud-trigger").getByText("Trabalhando offline").waitFor({state:"attached"});
    expect(await page.evaluate(() => window.driveTest.saved)).toEqual(first.saved);
    await device.setOffline(false);
    await button(page, /^Conta e sincronização.*Rev\. 2\b/).waitFor();
    await openDrive();
    await panel.getByText(/Última confirmação · r2/).waitFor();
    const second = await page.evaluate(() => window.driveTest);
    expect(Object.keys(second.saved)).toEqual([fileId]);
    expect(second.actions.filter(step=>step.startsWith("auto "))).toEqual(["auto POST", "auto PATCH"]);
    expect(await readProject(new Uint8Array(second.saved[fileId]!))).toEqual({status:"ok",project:(await account.read(id)).project});

    await action(page, "Fechar").click();
    await page.evaluate(() => {window.driveTest.externalEdit = true;});
    await rename(page, "Estudo final");
    await button(page, /^Conta e sincronização.*Rev\. 3\b/).waitFor();
    await openDrive();
    await panel.getByText("Conflito encontrado", {exact:true}).waitFor();
    expect(await page.evaluate(() => window.driveTest.saved)).toEqual(second.saved);
    await panel.getByRole("button",{name:"Salvar nova cópia automática"}).click();
    await panel.getByText(/Última confirmação · r3/).waitFor();
    const copies = await page.evaluate(() => window.driveTest.saved);
    expect(copies[fileId]).toEqual(second.saved[fileId]);
    expect(Object.keys(copies)).toHaveLength(2);
    const newId = Object.keys(copies).find(key => key !== fileId)!;
    expect(await readProject(new Uint8Array(copies[newId]!))).toEqual({status:"ok",project:(await account.read(id)).project});
    await enable.uncheck();
    expect(await enable.isChecked()).toBe(false);
    expect(await panel.getByRole("status").count()).toBe(0);
  }, 90000);

  test("SM-29 espera encerrada libera a edição e uma nova tentativa por gesto", async () => {
    const page = await (await newDevice()).open();
    await login(page, randomUUID());
    const id = await create(page, "Aula de leitura");
    await button(page, "Minhas partituras, SolanoMusic").click();
    await action(page, "Drive").click();
    await page.clock.install();
    await page.evaluate(() => { window.driveTest.pauseConsent = true; });
    const connect = action(page, "Conectar Google Drive");
    await connect.click();
    await page.waitForFunction(() => window.driveTest.scopes.length === 1);
    await page.clock.fastForward(180_001);
    const notice = dialog(page).getByText(/conexão com o Drive demorou demais/i);
    await notice.waitFor();
    await page.evaluate(() => {
      window.driveTest.pauseConsent = false;
      window.dispatchEvent(new Event("autorizar-tarde"));
    });
    await mkdir("build/qa", { recursive: true });
    for (const width of [1440, 360]) {
      await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
      await notice.scrollIntoViewIfNeeded();
      expect(await dialog(page).evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
      expect(await connect.isEnabled()).toBe(true);
      await page.screenshot({ path: "build/qa/drive-espera-" + width + ".png", animations: "disabled" });
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await action(page, "Fechar").click();
    await rename(page, "Aula pronta");
    await revision(page, 2);
    const copy = await download(page);
    expect(copy.project.score).toMatchObject({ id, title: "Aula pronta" });
    await button(page, "Minhas partituras, SolanoMusic").click();
    await action(page, "Drive").click();
    await connect.click();
    await action(page, "Salvar cópia no Drive").waitFor();
    expect(await page.evaluate(() => window.driveTest.gestures)).toEqual([true, true]);
    expect(await page.evaluate(() => window.driveTest.saved)).toEqual({});
  }, 90000);

  test("SM-32/33 após 401 distingue indexação pendente de mudança de pasta", async () => {
    const owner = randomUUID();
    const page = await (await newDevice()).open();
    await login(page, owner);
    const id = await create(page, "Aula de conjunto");
    await button(page, "Minhas partituras, SolanoMusic").click();
    await action(page, "Drive").click();
    const connect = action(page, "Conectar Google Drive");
    const save = action(page, "Salvar cópia no Drive");
    await connect.click();
    await dialog(page).getByText(/Autorização do Drive cancelada/).waitFor();
    await connect.click();
    await save.click();
    await dialog(page).getByText(/autorização do Drive expirou/i).waitFor();
    await page.evaluate(() => { window.driveTest.delayedIndex = true; });
    await connect.click();
    await save.click();
    await dialog(page).getByText(/Não foi possível confirmar a cópia/).waitFor();
    expect(await action(page, "Criar outra cópia").count()).toBe(0);
    const sent = await page.evaluate(() => {
      window.driveTest.delayedIndex = false;
      window.driveTest.parents["local-1"] = ["transferida"];
      return window.driveTest.saved["local-1"]!;
    });
    await save.click();
    await dialog(page).getByText(/A cópia do Drive mudou de pasta/).waitFor();
    expect(await page.evaluate(() => Object.keys(window.driveTest.saved))).toEqual(["local-1"]);
    await action(page, "Criar outra cópia").click();
    await dialog(page).getByText(/Cópia confirmada no Drive/).waitFor();
    const audit = await page.evaluate(() => window.driveTest);
    expect(audit.parents).toEqual({ "local-1": ["transferida"], "local-2": [] });
    expect(audit.saved).toEqual({ "local-1": sent, "local-2": sent });
    expect(audit.names["local-2"]).not.toBe(audit.names["local-1"]);
    expect(audit.actions.filter(item => item.startsWith("envio "))).toHaveLength(2);
    const { account } = await local.check(owner);
    expect(await account.history(id)).toMatchObject([{ revision: 1 }]);
  }, 90000);

  test("SM-29/56 pasta de destino, seletor acessível e reenvio da cópia confirmada", async () => {
    const page = await (await newDevice()).open();
    await login(page, randomUUID());
    await create(page, "Roteiro de ensaio");
    await button(page, "Minhas partituras, SolanoMusic").click();
    await action(page, "Drive").click();
    const connect = action(page, "Conectar Google Drive");
    await connect.click();
    await dialog(page).getByText(/Autorização do Drive cancelada/).waitFor();
    await connect.click();
    const destination = page.getByRole("group", { name: "Destino no Drive" });
    const choose = action(page, "Escolher pasta");
    await destination.getByText("Meu Drive", { exact: true }).waitFor({ timeout: 3500 });
    await page.evaluate(() => { window.driveTest.pauseFolder = true; });
    await choose.click({ timeout: 3500 });
    await button(page, "Controle ensaio").click();
    await page.waitForFunction(() => window.driveTest.validating);
    expect(await action(page, "Salvar cópia no Drive").isDisabled()).toBe(true);
    await page.evaluate(() => {
      window.driveTest.pauseFolder = false;
      window.dispatchEvent(new Event("liberar-pasta"));
    });
    await destination.getByText("Pasta de ensaio", { exact: true }).waitFor();
    await expect.poll(() => choose.evaluate(el => el === document.activeElement)).toBe(true);
    await choose.click();
    await button(page, "Controle cancelar").click();
    await destination.getByText("Pasta de ensaio", { exact: true }).waitFor();
    await dialog(page).getByText("Roteiro de ensaio · r1.solano", { exact: true }).waitFor();
    await mkdir("build/qa", { recursive: true });
    async function screenshots(prefix: string) {
      for (const width of [1440, 360]) {
        await page.setViewportSize({ width, height: width === 360 ? 800 : 900 });
        await destination.scrollIntoViewIfNeeded();
        await destination.getByText(/herdar.*permissões/i).waitFor();
        expect(await dialog(page).evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
        expect(await destination.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
        await page.screenshot({ path: "build/qa/" + prefix + "-" + width + ".png", animations: "disabled" });
      }
    }
    await screenshots("pasta-drive");
    const save = action(page, "Salvar cópia no Drive");
    await save.click();
    await dialog(page).getByText(/autorização do Drive expirou/i).waitFor();
    await connect.click();
    await choose.click();
    await button(page, "Controle estudo").click();
    await destination.getByText("Pasta de estudo", { exact: true }).waitFor();
    await dialog(page).getByText(/Envio pendente.*Pasta de ensaio/).waitFor();
    await dialog(page).getByText("Roteiro de ensaio · cópia 2 · r1.solano", { exact: true }).waitFor();
    await action(page, "Conferir envio anterior").click();
    await dialog(page).getByText(/Cópia confirmada no Drive/).waitFor();
    await choose.click();
    await button(page, "Controle ensaio").click();
    await destination.getByText("Pasta de ensaio", { exact: true }).waitFor();
    await action(page, "Fechar").click();
    await button(page, "Exportar").click();
    await action(page, "Google Drive").click();
    await destination.getByText("Pasta de ensaio", { exact: true }).waitFor();
    await dialog(page).getByText("Conferir arquivo e tamanho",{exact:true}).click();
    await dialog(page).getByLabel("Formato da conferência").selectOption("midi");
    const prepare=action(page,"Preparar arquivo");
    const ready=action(page,"Enviar cópia conferida ao Drive");
    await prepare.click();
    await ready.waitFor();
    expect(await page.evaluate(()=>window.driveTest.actions.filter(item=>item.startsWith("envio ")).length)).toBe(1);
    await page.evaluate(() => { window.driveTest.pauseFolder = true; });
    await choose.click();
    await button(page, "Controle estudo").click();
    await page.waitForFunction(() => window.driveTest.validating);
    expect(await action(page, /^Salvar no Drive, MIDI,/).isDisabled()).toBe(true);
    expect(await ready.isDisabled()).toBe(true);
    await page.evaluate(() => {
      window.driveTest.pauseFolder = false;
      window.dispatchEvent(new Event("liberar-pasta"));
    });
    await destination.getByText("Pasta de estudo", { exact: true }).waitFor();
    expect(await ready.count(),"Ao trocar de pasta, conferir o novo destino antes do envio").toBe(0);
    await prepare.click();
    await ready.waitFor();
    await action(page,"Usar Meu Drive").click();
    await destination.getByText("Meu Drive", { exact: true }).waitFor();
    expect(await ready.count(),"A volta para Meu Drive também invalida a conferência").toBe(0);
    await choose.click();
    await button(page, "Controle estudo").click();
    await destination.getByText("Pasta de estudo", { exact: true }).waitFor();
    await screenshots("pasta-exportar");
    await choose.click();
    await button(page, "Controle longa").click();
    await destination.getByText(/Acompanhamentos A{90}/).waitFor();
    expect(await destination.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await prepare.click();
    await ready.waitFor();
    const size=Number(await dialog(page).locator("[data-file-bytes]").getAttribute("data-file-bytes"));
    expect(size).toBeGreaterThan(30);
    await ready.click();
    await button(page, "Exportar").click();
    await dialog(page).getByText("Salvo no Drive · r1", { exact: true }).waitFor();
    const data = await page.evaluate(() => window.driveTest);
    expect(data.parents).toEqual({ "local-1": ["ensaio"], "local-2": ["longa"] });
    expect(data.saved["local-2"]).toHaveLength(size);
    expect(data.names["local-1"]).toBe("Roteiro de ensaio · r1.solano");
    expect(data.names["local-2"]).toMatch(/r1\.mid$/);
    expect(data.actions.filter(item => item.startsWith("envio "))).toHaveLength(2);
    const receipt = page.getByRole("region", { name: "Última exportação" });
    await receipt.getByText(/Acompanhamentos A{90}/).waitFor();
    expect(await receipt.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    expect(await dialog(page).evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    await action(page, "Google Drive").click();
    await action(page, "Usar Meu Drive").click();
    await receipt.getByText(/Acompanhamentos A{90}/).waitFor();
    await destination.getByText("Meu Drive", { exact: true }).waitFor();
  }, 70000);

  test("I01 e I04 recusam o Drive, salvam, baixam e confirmam o envio interrompido sem duplicação", async () => {
    const owner = randomUUID();
    const page = await (await newDevice()).open();
    await login(page, owner);
    expect(await page.evaluate(() => window.driveTest.scopes)).toEqual([]);
    await action(page, "Drive").click();
    await action(page, "Conectar Google Drive").click();
    await dialog(page).getByText(/Autorização do Drive cancelada/).waitFor();
    await action(page, "Biblioteca").click();
    const id = await create(page, "Estudo de continuidade");
    const { account } = await local.check(owner);
    const saved = (await account.read(id)).project;
    expect((await download(page)).project).toEqual(saved);

    await button(page, "Minhas partituras, SolanoMusic").click();
    await action(page, "Drive").click();
    await action(page, "Conectar Google Drive").click();
    await action(page, "Salvar cópia no Drive").click();
    await dialog(page).getByText(/autorização do Drive expirou/i).waitFor();
    expect(await page.evaluate(() => window.driveTest.scopes.length)).toBe(2);
    await action(page, "Conectar Google Drive").click();
    await action(page, "Salvar cópia no Drive").click();
    await dialog(page).getByText(/Cópia confirmada no Drive/).waitFor();
    const audit = await page.evaluate(() => window.driveTest);
    expect(audit.gestures).toEqual([true, true, true]);
    expect(audit.scopes).toEqual(Array(3).fill("https://www.googleapis.com/auth/drive.file"));
    expect(Object.keys(audit.saved)).toEqual(["local-1"]);
    const requestId = audit.actions[0]?.split(" ")[1];
    expect(requestId).toBeTruthy();
    expect(audit.actions).toEqual([
      "consulta " + requestId, "reserva", "início " + requestId,
      "envio " + requestId, "consulta " + requestId, "raiz " + requestId,
    ]);
    expect(await readProject(new Uint8Array(audit.saved["local-1"]!))).toEqual({ status: "ok", project: saved });
    expect(await account.list()).toMatchObject([{ id, revision: 1 }]);
    await dialog(page).getByRole("button", { name: /Estudo de continuidade.*Abrir como nova partitura/ }).click();
    await revision(page, 1);
    const copy = (await download(page)).project;
    expect(copy.score.id).not.toBe(id);
    expect(copy.score.parts).toEqual(saved.score.parts);
    expect((await account.read(id)).project).toEqual(saved);
  }, 90000);

  test("SM-34 rascunho pendente, conta r18 e Drive r16 permanecem distinguíveis", async () => {
    const owner = randomUUID();
    const { account } = await local.check(owner);
    const score = createScore("Dueto", ["flute", "clarinet"], 2);
    for (let base = 0; base < 16; base++) {
      score.score.title = "Dueto " + (base + 1);
      score.score.revision = base + 1;
      await account.append({ base, operationId: randomUUID(), project: score });
    }
    const device = await newDevice();
    const page = await device.open();
    await login(page, owner);
    await dialog(page).getByRole("button", { name: /Dueto 16.*Revisão 16/ }).click();
    await revision(page, 16);
    await button(page, "Minhas partituras, SolanoMusic").click();
    await action(page, "Drive").click();
    const connect = action(page, "Conectar Google Drive");
    const send = action(page, "Salvar cópia no Drive");
    await connect.click();
    await dialog(page).getByText(/Autorização do Drive cancelada/).waitFor();
    await connect.click();
    await send.click();
    await dialog(page).getByText(/autorização do Drive expirou/i).waitFor();
    await connect.click();
    await send.click();
    await dialog(page).getByText(/Cópia confirmada no Drive/).waitFor();
    await action(page, "Fechar").click();
    for (const n of [17, 18]) {
      await rename(page, "Dueto " + n);
      await revision(page, n);
    }
    await device.setOffline(true);
    await page.waitForFunction(() => !navigator.onLine);
    await rename(page, "Dueto a sincronizar");
    await button(page, "Salvar").click();
    await page.locator(".cloud-trigger.attention").waitFor();
    await button(page, /^Conta e sincronização/).click();
    const status = dialog(page).locator(".status-list");
    await status.waitFor();
    const labels = await status.locator("p").allInnerTexts();
    expect(labels[1]).toMatch(/Na conta\s+Revisão 18/);
    expect(labels[2]).toMatch(/Drive\s+Revisão 16/);
    expect(labels[0]).toMatch(/Neste aparelho.*pendente/is);
    expect((await account.read(score.score.id)).revision).toBe(18);
    const drive = await page.evaluate(() => window.driveTest.saved);
    expect(Object.keys(drive)).toEqual(["local-1"]);
    expect(await readProject(Uint8Array.from(drive["local-1"]!))).toEqual({ status: "ok", project: score });
    for (const width of [360, 1440]) {
      await page.setViewportSize({ width, height: width === 360 ? 800 : 960 });
      await status.evaluate(el => el.scrollIntoView({ block: "center", behavior: "instant" }));
      expect(await dialog(page).evaluate(el => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      await mkdir("build/qa", { recursive: true });
      await page.screenshot({ path: "build/qa/estados-drive-" + width + ".png", scale: "css" });
    }
    await action(page, "Drive").click();
    expect(await send.isDisabled()).toBe(true);
    await action(page, "Fechar").click();
    await device.setOffline(false);
    await revision(page, 19);
    await button(page, /^Conta e sincronização/).click();
    await status.waitFor();
    const confirmed = await status.locator("p").allInnerTexts();
    expect(confirmed[0]).not.toMatch(/pendente/i);
    expect(confirmed[1]).toMatch(/Na conta\s+Revisão 19/);
    expect(confirmed[2]).toMatch(/Drive\s+Revisão 16/);
    expect(await page.evaluate(() => window.driveTest.saved)).toEqual(drive);
  }, 90000);

  test("I04 a cópia externa alterada permanece editável ao escolher salvar outra cópia", async () => {
    const owner = randomUUID();
    const page = await (await newDevice()).open();
    await login(page, owner);
    const id = await create(page, "Estudo A");
    const { account } = await local.check(owner);
    const original = (await account.read(id)).project;
    const changed = structuredClone(original);
    changed.score.title = "Estudo B";
    const external = await writeProject(changed);

    await button(page, "Minhas partituras, SolanoMusic").click();
    await action(page, "Drive").click();
    await action(page, "Conectar Google Drive").click();
    await dialog(page).getByText(/Autorização do Drive cancelada/).waitFor();
    await action(page, "Conectar Google Drive").click();
    await action(page, "Salvar cópia no Drive").click();
    await dialog(page).getByText(/autorização do Drive expirou/i).waitFor();
    const sent = await page.evaluate(() => window.driveTest.saved["local-1"]!);
    expect(sent.length).toBe(external.length);
    await page.evaluate(bytes => {
      window.driveTest.saved["local-1"] = bytes;
      window.driveTest.omitChecksum = true;
    }, Array.from(external));

    await action(page, "Conectar Google Drive").click();
    await action(page, "Salvar cópia no Drive").click();
    await dialog(page).getByText(/A cópia do Drive mudou/).waitFor();
    expect(await page.evaluate(() => Object.keys(window.driveTest.saved))).toEqual(["local-1"]);
    await action(page, "Criar outra cópia").click();
    await dialog(page).getByText(/Cópia confirmada no Drive/).waitFor();
    const copies = await page.evaluate(() => window.driveTest.saved);
    expect(Object.keys(copies)).toEqual(["local-1", "local-2"]);
    const names = await page.evaluate(() => window.driveTest.names);
    expect(names["local-1"]).toBe("Estudo A · r1.solano");
    expect(names["local-2"]).not.toBe(names["local-1"]);
    expect(names["local-2"]).toMatch(/Estudo A.*r1\.solano$/);
    expect(copies["local-1"]).toEqual(Array.from(external));
    expect(copies["local-2"]).toEqual(sent);
    for (const [key, project] of [["local-1", changed], ["local-2", original]] as const) {
      expect(await readProject(new Uint8Array(copies[key]!))).toEqual({ status: "ok", project });
    }
    expect((await account.read(id)).project).toEqual(original);
    expect(await account.history(id)).toMatchObject([{ revision: 1 }]);

    // Abrir a versão editada por fora exige comparar os conteúdos,
    // mesmo quando a numeração gravada nos metadados coincide.
    const externalFile = dialog(page).getByRole("button", { name: /Estudo A · r1\.solano.*Abrir como nova partitura/ });
    await externalFile.click();
    await dialog(page).getByText(/Drive · revisão 1 · Estudo B/).waitFor();
    await dialog(page).getByText(/Conta · revisão 1 · Estudo A/).waitFor();
    await action(page, "Cancelar comparação").click();
    expect(await account.list()).toHaveLength(1);
    await externalFile.click();
    await action(page, "Restaurar como nova revisão").click();
    expect((await account.read(id)).project).toEqual(original);
    await action(page, "Confirmar nova revisão na conta").click();
    await revision(page, 2);
    expect((await account.read(id, 2)).project).toEqual(changed);
    expect((await account.read(id, 1)).project).toEqual(original);
    expect(await page.evaluate(() => window.driveTest.saved)).toEqual(copies);
    await button(page, "Minhas partituras, SolanoMusic").click();
    await action(page, "Histórico").click();
    await dialog(page).getByText(/Antes de restaurar do Drive/).waitFor();
  }, 75000);

  test.each([
    { format: "MIDI", extension: "mid", mime: "audio/midi" },
    { format: "PDF", extension: "pdf", mime: "application/pdf" },
    { format: "MP3", extension: "mp3", mime: "audio/mpeg" },
  ])("I04 a tentativa de enviar $format conserva os bytes da revisão e uma única tarefa", async ({ format, extension, mime }) => {
    const page = await (await newDevice()).open();
    await login(page, randomUUID());
    await importCopy(page, await writeProject(study()));
    await revision(page, 1);
    let jobs = 0;
    const firstRender = local.renders.length;
    const downloadTypes: string[] = [];
    page.on("response", r => {
      if (r.url().startsWith(local.api + "/jobs/") && r.url().endsWith("/download"))
        downloadTypes.push(r.headers()["content-type"] ?? "");
    });
    page.on("request", r => {
      if (r.url() === local.api + "/exports" && r.method() === "POST") jobs++;
    });
    await button(page, "Exportar").click();
    await action(page, "Google Drive").click();
    const save = action(page, new RegExp("^Salvar no Drive, " + format + ","));
    if (format === "MP3") {
      expect(await save.isDisabled()).toBe(true);
      await dialog(page).getByRole("checkbox", { name: /Aceitar timbres/ }).check();
    }
    const queued = page.waitForResponse(r => r.url() === local.api + "/exports" && r.request().method() === "POST");
    await save.click();
    expect((await queued).status()).toBe(202);
    await button(page, "Exportar").click();
    const panel = dialog(page);
    const retry = action(page, "Conectar e enviar ao Drive");
    await panel.getByText(/Pronto para enviar · r1/).waitFor({ timeout: 45000 });
    await retry.click();
    await panel.getByText(/Autorização do Drive cancelada/).waitFor();
    await retry.click();
    await panel.getByText(/autorização do Drive expirou/i).waitFor();
    const [file] = await Promise.all([page.waitForEvent("download"), action(page, "Baixar a mesma revisão").click()]);
    expect(file.suggestedFilename()).toMatch(/^Cordas ligadas.*grade.*r1[.]/);
    expect(file.suggestedFilename().endsWith("r1." + extension)).toBe(true);
    const bytes = await readFile(await file.path());
    if (format === "MIDI") expect(bytes.toString("ascii", 0, 4)).toBe("MThd");
    if (format === "PDF") expect(bytes.toString("ascii", 0, 5)).toBe("%PDF-");
    if (format === "MP3") expect(bytes.readUInt16BE(0) & 0xffe0).toBe(0xffe0);

    await action(page, "Fechar").click();
    await rename(page, "Estudo posterior à exportação");
    await revision(page, 2);
    await button(page, "Exportar").click();
    await action(page, "Google Drive").click();
    await action(page, "Escolher pasta").click({ timeout: 3500 });
    await button(page, "Controle estudo").click();
    await panel.getByText("Pasta de estudo", { exact: true }).waitFor();
    const [again] = await Promise.all([page.waitForEvent("download"), action(page, "Baixar a mesma revisão").click()]);
    expect(again.suggestedFilename()).toBe(file.suggestedFilename());
    expect((await readFile(await again.path())).equals(bytes)).toBe(true);
    await retry.click();
    await panel.getByText("Salvo no Drive · r1", { exact: true }).waitFor();
    await panel.getByText(/Destino desta entrega.*Meu Drive/).waitFor();
    expect(await page.evaluate(() => window.driveTest.parents["local-1"])).toEqual([]);
    const audit = await page.evaluate(() => window.driveTest);
    expect(audit.gestures).toEqual([true, true, true]);
    expect(audit.scopes).toEqual(Array(3).fill("https://www.googleapis.com/auth/drive.file"));
    expect(Object.keys(audit.saved)).toEqual(["local-1"]);
    expect(audit.names["local-1"]).toBe(file.suggestedFilename());
    expect(Buffer.from(audit.saved["local-1"]!).equals(bytes)).toBe(true);
    expect(audit.actions.filter(a => a.startsWith("envio "))).toHaveLength(1);
    expect(audit.actions.at(-2)).toBe(audit.actions[0]);
    expect(audit.actions.at(-1)).toBe(audit.actions[0]!.replace("consulta ", "raiz "));
    expect(jobs).toBe(1);
    expect(downloadTypes).toEqual([mime]);
    expect(local.renders.slice(firstRender)).toEqual([format.toLowerCase()]);
  }, 90000);

  test("I02 reabre a última edição no aparelho ainda sem rede e envia uma vez ao reconectar", async () => {
    const owner = randomUUID();
    const device = await newDevice();
    const page = await device.open();
    await login(page, owner);
    const id = await create(page, "Estudo inicial");
    await device.setOffline(true);
    await page.waitForFunction(() => !navigator.onLine);
    await page.locator('[data-command="voice-2"]').click();
    const pitch = await enterPitch(page, "d");
    await page.keyboard.press("ArrowLeft");
    await page.keyboard.press("Control+k");
    const palette = page.locator('[data-palette="primary"]');
    await palette.locator("input").first().fill("Letra");
    await palette.getByRole("button", { name: /^Letra / }).first().click();
    await dialog(page).locator('[name="language"]').fill("pt-BR");
    await dialog(page).locator('textarea[name="value"]').fill("Sol");
    await action(page, "Confirmar").click();
    await rename(page, "Última edição sem rede");
    await button(page, "Salvar").click();
    await page.locator(".notice").filter({ hasText: /Sem resposta da biblioteca/ }).waitFor();
    await page.locator(".cloud-trigger.attention").waitFor();
    await page.close();
    const next = await device.open();
    await dialog(next).getByRole("button", { name: /Última edição sem rede.*Retomar/ }).click();
    await next.locator(".cloud-trigger.attention").waitFor();
    expect(await next.evaluate(() => navigator.onLine)).toBe(false);
    const { account } = await local.check(owner);
    expect(await account.history(id)).toMatchObject([{ revision: 1 }]);
    let posts = 0;
    next.on("request", r => {
      if (r.url() === local.api + "/scores/" + id + "/revisions" && r.method() === "POST") posts++;
    });
    await device.setOffline(false);
    await next.waitForFunction(() => navigator.onLine);
    await revision(next, 2);
    const current = (await account.read(id)).project;
    expect(current.score.title).toBe("Última edição sem rede");
    const voices = current.score.parts[0]!.measures[0]!.voices;
    expect(voices[0]!.events[0]!.kind).toBe("rest");
    expect(voices[1]!.lyricLanguages).toEqual(["pt-BR"]);
    expect(voices[1]!.events[0]).toMatchObject({ kind: "note", midi: pitch, lyrics: ["Sol"] });
    expect(await account.history(id)).toMatchObject([{ revision: 2 }, { revision: 1 }]);
    expect(posts).toBe(1);
  }, 75000);

  test("I03 a limpeza preserva dois rascunhos offline após retomar a mesma cópia", async () => {
    const owner = randomUUID();
    const device = await newDevice();
    const first = await device.open();
    await login(first, owner);
    const id = await create(first, "Estudo da turma");
    await device.setOffline(true);
    await rename(first, "Revisão compartilhada");
    await first.locator(".cloud-trigger.attention").waitFor();

    // A segunda aba lista o rascunho antes da confirmação, mas só o abre depois.
    const second = await device.open();
    const resume = dialog(second).getByRole("button", { name: /Revisão compartilhada.*Retomar/ });
    await resume.waitFor();
    await device.setOffline(false);
    await revision(first, 2);
    await resume.click();
    await revision(second, 2);

    await device.setOffline(true);
    await rename(second, "Estudo da segunda aba");
    await second.locator(".cloud-trigger.attention").waitFor();
    await button(first, /^Conta e sincronização/).click();
    await action(first, "Limpar cópias confirmadas").click();
    await action(first, "Confirmar limpeza neste aparelho").click();
    await dialog(first).getByText(/Limpeza concluída/).waitFor();
    await action(first, "Fechar").click();
    await rename(first, "Estudo da primeira aba");
    await first.locator(".cloud-trigger.attention").waitFor();
    await second.close();
    await first.close();

    const reopened = await device.open();
    const pending = (title: RegExp) => dialog(reopened).getByRole("button", { name: title });
    await pending(/Estudo da primeira aba.*Retomar/).waitFor();
    await pending(/Estudo da segunda aba.*Retomar/).waitFor();
    const { account } = await local.check(owner);
    expect(await account.history(id)).toMatchObject([{ revision: 2 }, { revision: 1 }]);
  }, 75000);

  test("I03 duas abas com a mesma base conservam a obra confirmada e a cópia em conflito", async () => {
    const owner = randomUUID();
    const device = await newDevice();
    const first = await device.open();
    await login(first, owner);
    const id = await create(first, "Base compartilhada");
    const second = await device.open();
    await dialog(second).getByRole("button", { name: /Base compartilhada.*Revisão 1/ }).click();
    await revision(second, 1);
    const pitchA = await enterPitch(first, "c");
    await revision(first, 2);
    const pitchB = await enterPitch(second, "d");
    expect(pitchA).not.toBe(pitchB);
    await second.locator(".cloud-trigger.attention").waitFor();
    await button(second, /^Conta e sincronização/).click();
    await dialog(second).getByText(/Na conta · Base compartilhada · revisão 2/).waitFor();
    await dialog(second).getByText(/Neste aparelho · Base compartilhada/).waitFor();
    await dialog(second).getByText(/Diferenças em .*compassos 1/).waitFor();
    const compare = dialog(second).locator(".conflict");
    expect(await compare.innerText()).toMatch(/Conta de edição.*@example\.test/);
    expect((await compare.innerText()).match(/\d+ compassos · Composição/g)).toHaveLength(2);
    await action(second, "Manter as duas versões").click();
    await revision(second, 1);
    const { account } = await local.check(owner);
    const list = await account.list();
    expect(list).toHaveLength(2);
    const copy = list.find(s => s.id !== id)!;
    expect(copy).toMatchObject({ title: "Base compartilhada (cópia)", revision: 1 });
    for (const [score, pitch] of [[id, pitchA], [copy.id, pitchB]] as const) {
      const project = (await account.read(score)).project;
      const part = project.score.parts[0]!;
      const offset = project.instruments.find(i => i.id === part.instrumentId)!.writtenOffset;
      expect(part.measures[0]!.voices[0]!.events[0]).toMatchObject({ kind: "note", midi: pitch - offset });
    }
    expect(await account.history(id)).toMatchObject([{ revision: 2 }, { revision: 1 }]);
  }, 75000);

  test("I05 trocar a conta oculta obra, histórico, rascunho, tarefa e download da sessão anterior", async () => {
    const [a, b] = [randomUUID(), randomUUID()] as const;
    const device = await newDevice();
    const page = await device.open();
    await login(page, a);
    const id = await create(page, "Estudo da primeira conta");
    const history = await device.open();
    await dialog(history).getByRole("button", { name: /Estudo da primeira conta.*Revisão 1/ }).click();
    await revision(history, 1);
    await history.goto("about:blank");
    await page.bringToFront();
    await button(page, "Exportar").click();
    const [queued, file] = await Promise.all([
      page.waitForResponse(r => r.url() === local.api + "/exports" && r.request().method() === "POST"),
      page.waitForEvent("download"), action(page, /^Baixar MIDI,/).click(),
    ]);
    expect(queued.status()).toBe(202);
    const { jobId } = await queued.json() as { jobId: string };
    expect((await readFile(await file.path())).toString("ascii", 0, 4)).toBe("MThd");
    if (await dialog(page).isVisible()) await action(page, "Fechar").click();
    await page.context().setOffline(true);
    await rename(page, "Rascunho da primeira conta");
    await page.locator(".cloud-trigger.attention").waitFor();
    await button(page, /^Conta e sincronização/).click();
    await action(page, "Sair da conta").click();
    await dialog(page).getByText(/Há alterações pendentes.*retomá-las/).waitFor();
    await action(page, "Confirmar saída").click();
    await dialog(page).waitFor({ state: "hidden" });
    await page.context().setOffline(false);
    await login(page, b);
    await dialog(page).getByText(/Crie sua primeira partitura/).waitFor();
    expect(await page.getByText(/da primeira conta/).count()).toBe(0);
    expect(await page.getByText(a + "@example.test").count()).toBe(0);
    expect(await dialog(page).locator("svg.score-thumb").count()).toBe(0);
    await history.goBack();
    await dialog(history).getByText(/Crie sua primeira partitura/).waitFor();
    expect(await history.getByText(/da primeira conta/).count()).toBe(0);
    expect(await dialog(history).locator("svg.score-thumb").count()).toBe(0);
    await action(history, "Conta").click();
    await dialog(history).getByText(b + "@example.test", { exact: true }).waitFor();
    await history.close();
    const other = await local.check(b);
    expect(await other.account.list()).toEqual([]);
    for (const path of ["/scores/" + id, "/scores/" + id + "/revisions",
      "/scores/" + id + "/revisions/1", "/jobs/" + jobId, "/jobs/" + jobId + "/download"]) {
      const body = await other.denied(path);
      expect(body).toEqual({ error: expect.any(String) });
      expect(JSON.stringify(body)).not.toContain(id);
      expect(JSON.stringify(body)).not.toContain(jobId);
      expect(JSON.stringify(body)).not.toContain("primeira conta");
    }
    await action(page, "Fechar").click();
    await button(page, "Exportar").click();
    expect(await dialog(page).getByRole("region", { name: "Última exportação" }).count()).toBe(0);
    expect(await action(page, "Baixar a mesma revisão").count()).toBe(0);
    await action(page, "Fechar").click();
    await button(page, /^Conta e sincronização/).click();
    await action(page, "Sair da conta").click();
    await action(page, "Confirmar saída").click();
    await dialog(page).waitFor({ state: "hidden" });
    await login(page, a);
    await dialog(page).getByRole("button", { name: /Rascunho da primeira conta.*Retomar/ }).click();
    await revision(page, 2);
    expect((await (await local.check(a)).account.read(id)).project.score.title).toBe("Rascunho da primeira conta");
  }, 90000);

  test("I05 no aparelho compartilhado a saída avisa da edição em memória e oferece o arquivo", async () => {
    const page = await (await newDevice()).open();
    await login(page, randomUUID(), false);
    const id = await create(page, "Estudo no aparelho comum");
    await page.context().setOffline(true);
    await rename(page, "Rascunho em memória");
    await page.locator(".cloud-trigger.attention").waitFor();
    await button(page, /^Conta e sincronização/).click();
    await action(page, "Sair da conta").click();
    await dialog(page).getByText(/Sair agora pode apagar sua edição/).waitFor();
    const [file] = await Promise.all([
      page.waitForEvent("download"), action(page, "Baixar minha edição").click(),
    ]);
    expect(await readProject(await readFile(await file.path()))).toMatchObject({
      status: "ok", project: { score: { id, title: "Rascunho em memória" } },
    });
    await action(page, "Confirmar saída").click();
    await dialog(page).waitFor({ state: "hidden" });
    await page.context().setOffline(false);
    await login(page, randomUUID(), false);
    await dialog(page).getByText(/Crie sua primeira partitura/).waitFor();
    expect(await page.getByText(/Estudo no aparelho comum|Rascunho em memória/).count()).toBe(0);
    await page.reload();
    await button(page, /^Conta e sincronização/).click();
    await action(page, "Entrar com Google").waitFor();
    expect(await page.getByText(/Estudo no aparelho comum|Rascunho em memória/).count()).toBe(0);
  }, 75000);

  test("I11 outro aparelho lê vozes, relações, TAB e quebras e restaura a revisão 2 na 6 sem perder a 5", async () => {
    const owner = randomUUID();
    const page = await (await newDevice()).open();
    await login(page, owner);
    const source = study();
    await importCopy(page, await writeProject(source));
    await revision(page, 1);
    const { account } = await local.check(owner);
    const library = await account.list();
    expect(library).toHaveLength(1);
    const { id } = library[0]!;
    for (let n = 2; n <= 5; n++) {
      await rename(page, "Cordas ligadas " + n);
      await revision(page, n);
    }
    const version2 = (await account.read(id, 2)).project;
    const version5 = (await account.read(id, 5)).project;
    expect(version5.score.parts).toEqual(source.score.parts);
    expect(version5.layouts).toEqual(source.layouts);
    expect(version5.instruments).toEqual(source.instruments);
    const { bytes, project } = await download(page);
    expect(project).toEqual(version5);

    const other = await (await newDevice()).open();
    await button(other, "Minhas partituras, SolanoMusic").click();
    await importCopy(other, bytes);
    await other.locator(".piece").filter({ hasText: "Cordas ligadas 5" }).waitFor();
    const reopened = parseProject(await other.evaluate(() =>
      JSON.parse(localStorage.getItem("solano:obra:" + localStorage.getItem("solano:atual"))!).project));
    expect(reopened.score.id).not.toBe(id);
    expect(reopened.score.parts).toEqual(version5.score.parts);
    expect(reopened.layouts).toEqual(version5.layouts);
    expect(reopened.instruments).toEqual(version5.instruments);

    await login(other, owner);
    await dialog(other).getByRole("button", { name: /Cordas ligadas 5.*Revisão 5/ }).click();
    async function restore(from: number, next: number) {
      await button(other, "Minhas partituras, SolanoMusic").click();
      await action(other, "Histórico").click();
      await dialog(other).locator(".revision").filter({ hasText: "Revisão " + from + " ·" })
        .getByRole("button", { name: "Restaurar", exact: true }).click();
      await action(other, "Confirmar restauração da revisão " + from).click();
      await revision(other, next);
    }
    await restore(2, 6);
    expect((await account.read(id, 6)).project).toEqual(version2);
    expect((await account.read(id, 5)).project).toEqual(version5);
    await restore(5, 7);
    expect((await download(other)).project).toEqual(version5);
    expect((await account.history(id)).map(r => [r.revision, r.restoredFrom])).toEqual([
      [7, 5], [6, 2], [5, undefined], [4, undefined], [3, undefined], [2, undefined], [1, undefined],
    ]);
    const previous = await account.history(id);
    expect(previous[1]?.checkpoint).toBe("restore");
    expect(previous[2]?.checkpoint).toBe("restore");
    const [marked] = await Promise.all([
      other.waitForResponse(r => r.url() === local.api + "/scores/" + id + "/checkpoint"),
      importCopy(other, bytes),
    ]);
    expect(marked.status()).toBe(200);
    await revision(other, 1);
    expect((await account.history(id))[0]).toMatchObject({ revision: 7, checkpoint: "import", restoredFrom: 5 });
    expect((await account.read(id, 7)).project).toEqual(version5);
  }, 90000);

  test("I11 isola duas revisões danificadas e recupera uma cópia sem substituir a obra", async () => {
    const owner = randomUUID();
    const { account } = await local.check(owner);
    const project = createScore("Original do conjunto", "flute", 3);
    const id = project.score.id;
    await account.append({ base: 0, operationId: randomUUID(), project });
    await account.nameRevision(id, (await account.history(id))[0]!, 1, "Leitura do grupo");
    project.score.parts[0]!.measures.pop();
    for (const base of [1, 2]) {
      project.score.title = "Original " + (base + 1);
      await account.append({ base, operationId: randomUUID(), project });
    }
    const first = await account.read(id, 1);
    const { id: uid } = await account.account();
    const { pathOf } = await import("../../src/api/scores");
    const { initializeApp, deleteApp } = await import("firebase-admin/app");
    const { getFirestore } = await import("firebase-admin/firestore");
    expect(process.env.FIRESTORE_EMULATOR_HOST).toMatch(/^127\.0\.0\.1:\d+$/);
    const demo = initializeApp({ projectId: "demo-solano" }, randomUUID());
    try {
      const root = getFirestore(demo).doc(pathOf(uid, id));
      for (const n of [2, 3]) await root.collection("revisions").doc(String(n)).collection("solanoChunks").doc("0").delete();
    } finally {
      await deleteApp(demo);
    }
    const page = await (await newDevice()).open();
    await page.setViewportSize({ width: 360, height: 760 });
    await login(page, owner);
    await dialog(page).getByRole("button", { name: /Original 3.*Revisão 3/ }).click();
    await dialog(page).getByText(/Revisão 3 danificada/).waitFor();
    await dialog(page).getByText(/Última revisão íntegra.*1/).waitFor();
    const [diagnostic] = await Promise.all([
      page.waitForEvent("download"), action(page, "Baixar diagnóstico").click(),
    ]);
    expect(JSON.parse(await readFile(await diagnostic.path(), "utf8"))).toEqual({
      code: "revision_damaged", revision: 3, lastGood: 1,
    });
    const [saved] = await Promise.all([
      page.waitForEvent("download"), action(page, "Baixar revisão íntegra").click(),
    ]);
    expect(await readProject(await readFile(await saved.path()))).toMatchObject({ status: "ok", project: first.project });
    expect(await account.list()).toHaveLength(1);
    const panel = dialog(page).locator('[aria-label="Recuperação de revisão"]');
    expect(await panel.evaluate(element => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
    // Em 360 px o cabeçalho usa somente o ícone da conta.
    const [created] = await Promise.all([
      page.waitForResponse(r => r.url().startsWith(local.api + "/scores/") &&
        r.url().endsWith("/revisions") && r.request().method() === "POST"),
      action(page, "Recuperar como nova obra").click(),
    ]);
    expect(created.status()).toBe(200);
    await button(page, /^Conta e sincronização/).click();
    await dialog(page).getByText("Revisão 1", { exact: true }).waitFor();
    const library = await account.list();
    expect(library).toHaveLength(2);
    const copy = library.find(item => item.id !== id)!;
    expect((await account.read(copy.id)).project.score.parts).toEqual(first.project.score.parts);
    expect((await account.history(id))[2]).toMatchObject({ name: "Leitura do grupo", checkpoint: "structure" });
    await expect(account.read(id)).rejects.toMatchObject({ status: 500, revision: 3 });
  }, 75000);
});
