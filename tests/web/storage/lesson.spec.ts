import { strFromU8, strToU8, unzipSync } from "fflate";
import { PDFDocument } from "pdf-lib";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { readProject, type Project } from "../../../src/core/archive";
import { artifact, type Artifact, type Frozen } from "../../../src/workers/export/frozen";
import { lesson } from "../../../src/web/cloud/lesson";
import { createScore } from "../../../src/web/music";
import { download } from "../../../src/web/storage";

vi.mock("../../../src/web/storage", () => ({ download: vi.fn() }));
vi.mock("../../../src/web/export/deliver", () => ({ produce: vi.fn() }));

type Session = { id: string; api: { account: () => Promise<{ id: string }> } };
type Services = {
  editor: (signal: AbortSignal) => Promise<Uint8Array>;
  pdf: (frozen: Frozen, signal: AbortSignal) => Promise<Artifact>;
};
const run: (p: Project, options: { account: Session | null; signal: AbortSignal }, services: Services) => Promise<void> = lesson;
const bytes = strToU8("<html>Editor estático de controle</html>");

function sample() {
  const p = createScore("Pauta de controle", "clarinet", 2);
  p.score.revision = 18;
  const controller = new AbortController();
  const identify = vi.fn(async () => ({ id: "professora-ficticia", email: "controle@example.test" }));
  const account = { id: "professora-ficticia", api: { account: identify } };
  const services: Services = {
    editor: vi.fn(async () => bytes),
    pdf: vi.fn(async (f: Frozen) => {
      const doc = await PDFDocument.create();
      doc.setTitle(f.project.score.title);
      doc.addPage();
      return artifact(f, await doc.save());
    }),
  };
  return { p, controller, identify, services, options: { account, signal: controller.signal } };
}

beforeEach(() => {
  vi.clearAllMocks();
  // O código anterior também recebe uma página estática, sempre sem rede.
  vi.stubGlobal("location", { href: "https://aula.example.test/" });
  vi.stubGlobal("fetch", async () => new Response(strFromU8(bytes)));
  vi.stubGlobal("DOMParser", class {
    parseFromString() {
      return { getElementById: () => ({}), querySelector: (s: string) => s === "script[type=module]" ? {} : null };
    }
  });
});
afterEach(() => { vi.unstubAllGlobals(); });

test("SM-35 · congela a revisão no clique e só entrega depois da última confirmação da mesma conta", async () => {
  const { p, options, services, identify } = sample();
  const original = p.score.id;
  const action = run(p, options, services);
  p.score.title = "Outra edição";
  p.score.revision = 19;
  expect(download).not.toHaveBeenCalled();
  await action;
  expect(identify).toHaveBeenCalledTimes(2);
  expect(download).toHaveBeenCalledTimes(1);
  const [name, extension, archive] = vi.mocked(download).mock.calls[0]!;
  expect(name).toContain("Pauta de controle");
  expect(extension).toBe("zip");
  const files = unzipSync(archive);
  const part = await readProject(files["Partitura.solano"]!);
  if (part.status === "unsupported") throw new Error(part.message);
  expect(part.project.score).toMatchObject({ title: "Pauta de controle", revision: 18, id: original });
  const pdf = await PDFDocument.load(files["Partitura.pdf"]!);
  expect(pdf.getTitle()).toBe(part.project.score.title);
  const help = strFromU8(files["Como abrir.txt"]!);
  expect(help).toContain("r18");
  expect(help).not.toMatch(/professora-ficticia|controle@example.test|Outra edição/i);
  expect(files["SolanoMusic.html"]).toEqual(bytes);
});

test.each(["antes", "depois", "conta trocada"])("SM-35 · sessão inválida %s impede o pacote protegido", async phase => {
  const { p, options, services, identify } = sample();
  if (phase !== "antes") identify.mockResolvedValueOnce({ id: options.account.id, email: "controle@example.test" });
  if (phase === "conta trocada") identify.mockResolvedValueOnce({ id: "outra", email: "outra@example.test" });
  else identify.mockRejectedValueOnce(Object.assign(new Error("Expirou"), { status: 401 }));
  await expect(run(p, options, services)).rejects.toThrow(/entre novamente/i);
  expect(download).not.toHaveBeenCalled();
  if (phase === "antes") expect(services.editor).not.toHaveBeenCalled();
  else expect(services.pdf).toHaveBeenCalledTimes(1);
});

test("SM-35 · uma interrupção após gerar o PDF não expõe ZIP parcial nem cancela o próximo preparo", async () => {
  const { p, services, options, controller } = sample();
  const pdf = services.pdf;
  services.pdf = async (f, signal) => {
    const file = await pdf(f, signal);
    controller.abort();
    return file;
  };
  await expect(run(p, options, services)).rejects.toThrow();
  expect(download).not.toHaveBeenCalled();
  await run(p, { account: null, signal: new AbortController().signal }, { ...services, pdf });
  expect(download).toHaveBeenCalledTimes(1);
});

test.each(["outra obra", "outra revisão", "PDF truncado"])("SM-35 · recusa a entrega de %s", async mode => {
  const { p, options, services } = sample();
  const pdf = services.pdf;
  services.pdf = async (f, signal) => {
    const file = await pdf(f, signal);
    if (mode === "outra obra") file.scoreId = "outra-obra";
    if (mode === "outra revisão") file.revision--;
    if (mode === "PDF truncado") file.bytes = strToU8("%PDF-1.7");
    return file;
  };
  await expect(run(p, options, services)).rejects.toThrow(/PDF|revisão/i);
  expect(download).not.toHaveBeenCalled();
});

test("SM-35 · cancelar libera a biblioteca sem aguardar a resposta da conta", async () => {
  const { p, options, services, identify, controller } = sample();
  let complete!: () => void;
  const pending = new Promise<void>(resolve => { complete = resolve; });
  identify.mockImplementationOnce(async () => {
    await pending;
    return { id: options.account.id, email: "controle@example.test" };
  });
  const result = run(p, options, services).then(() => "entregue", () => "cancelado");
  expect(identify).toHaveBeenCalledOnce();
  controller.abort();
  const nextTurn = new Promise<string>(resolve => setTimeout(() => resolve("bloqueado"), 0));
  const state = await Promise.race([result, nextTurn]);
  complete();
  await result;
  expect(state).toBe("cancelado");
  expect(services.editor).not.toHaveBeenCalled();
  expect(download).not.toHaveBeenCalled();
});
