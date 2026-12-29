import { zipSync, strToU8 } from "fflate";
import { type Project, writeProject } from "../../core/archive";
import { freezeExport, type Artifact, type Frozen } from "../../workers/export/frozen";
import { produce } from "../export/deliver";
import { download } from "../storage";
import { publishedEditor } from "./lesson-editor";

type LessonOptions = {
  account: { id: string; api: { account: () => Promise<{ id: string }> } } | null;
  signal: AbortSignal;
  stage?: (text: string) => void;
};

type Resources = {
  editor: (signal: AbortSignal) => Promise<Uint8Array>;
  pdf: (frozen: Frozen, signal: AbortSignal) => Promise<Artifact>;
};

const local: Resources = {
  editor: publishedEditor,
  pdf: (frozen, signal) => produce(frozen, signal, () => {}),
};

export class LessonSessionError extends Error {
  constructor() {
    super("Sessão expirada ou conta diferente. Entre novamente na mesma conta para preparar esta obra. Se já baixou o pacote, abra Partitura.pdf sem login.");
  }
}

function instructions(revision: number) {
  return [
    "SolanoMusic · Aula offline · revisão em tela r" + revision,
    "Preparada em " + new Date().toLocaleString("pt-BR"),
    "",
    "1. Extraia a pasta inteira antes da aula. Desligue a rede para conferir os arquivos.",
    "2. Abra Partitura.pdf sem internet. Confira o título, a primeira e a última página. Mesmo se a sessão expirar, você pode ler e imprimir esse PDF.",
    "3. Para editar ou ouvir, abra SolanoMusic.html em um navegador. Escolha Minhas partituras e depois Abrir .solano. Selecione Partitura.solano desta pasta.",
    "4. Para guardar as mudanças, escolha Exportar e Baixar .solano. O PDF desta pasta continua mostrando a versão original.",
    "",
    "Os arquivos abrem sem login. Guarde-os em um aparelho pessoal. Ao voltar à internet, entre na sua conta para importar a nova cópia se desejar.",
  ].join("\n");
}

function checkPdf(pdf: Artifact, frozen: Frozen) {
  const bytes = pdf.bytes;
  const decoder = new TextDecoder();
  if (pdf.scoreId !== frozen.project.score.id || pdf.requestId !== frozen.requestId ||
      pdf.revision !== frozen.revision || pdf.mime !== "application/pdf" ||
      decoder.decode(bytes.subarray(0, 5)) !== "%PDF-" ||
      !decoder.decode(bytes.subarray(-24)).trimEnd().endsWith("%%EOF")) {
    throw new Error("O PDF está incompleto ou pertence a outra revisão. Tente preparar a aula novamente.");
  }
}

async function verifyAccount(account: LessonOptions["account"], owner: string | undefined, signal: AbortSignal) {
  if (!account) return;
  signal.throwIfAborted();
  // A consulta de identidade também serve a outros fluxos da biblioteca.
  // Soltar só esta tarefa e ignorar uma resposta que chegue depois.
  let cancel = () => {};
  const cancelled = new Promise<never>((_, reject) => {
    cancel = () => reject(signal.reason);
    signal.addEventListener("abort", cancel, { once: true });
  });
  try {
    const identity = await Promise.race([account.api.account(), cancelled]);
    if (owner !== identity.id || owner !== account.id) throw new LessonSessionError();
  } catch (error) {
    signal.throwIfAborted();
    if (error instanceof LessonSessionError || (error instanceof Error && "status" in error &&
        (error.status === 401 || error.status === 403))) throw new LessonSessionError();
    throw new Error("Sem confirmação da conta. Confira a rede. Se já baixou o pacote, abra Partitura.pdf.");
  } finally {
    signal.removeEventListener("abort", cancel);
  }
}

/** A revisão é a da edição aberta no clique. Não consultar o Drive nem
 * substituir o projeto por uma revisão da conta durante a preparação. */
export async function prepareLesson(p: Project, options: LessonOptions, resources: Resources = local) {
  const { signal, account, stage } = options;
  const owner = account?.id;
  signal.throwIfAborted();
  const frozen = freezeExport(p, { format: "pdf" });
  if (account) stage?.("Confirmando a conta…");
  await verifyAccount(account, owner, signal);
  signal.throwIfAborted();
  stage?.("Baixando o editor para uso sem rede…");
  const editor = await resources.editor(signal);
  signal.throwIfAborted();
  if (!editor.length) throw new Error("A cópia do editor está vazia. Tente novamente.");
  stage?.("Guardando o projeto editável…");
  const project = await writeProject(frozen.project);
  signal.throwIfAborted();
  stage?.("Gerando o PDF da mesma revisão…");
  const pdf = await resources.pdf(frozen, signal);
  signal.throwIfAborted();
  checkPdf(pdf, frozen);
  stage?.("Conferindo os quatro arquivos…");
  const zip = zipSync({
    "SolanoMusic.html": editor,
    "Partitura.solano": [project, { level: 0 }],
    "Partitura.pdf": [pdf.bytes, { level: 0 }],
    "Como abrir.txt": strToU8(instructions(frozen.revision)),
  }, { level: 1 });
  // Revalidar depois da última operação demorada. Nenhum arquivo é
  // disponibilizado, armazenado no navegador ou enviado antes desta barreira.
  await verifyAccount(account, owner, signal);
  signal.throwIfAborted();
  return { title: frozen.project.score.title, revision: frozen.revision, zip };
}

export async function lesson(p: Project, options: LessonOptions, resources: Resources = local) {
  const result = await prepareLesson(p, options, resources);
  options.signal.throwIfAborted();
  download(result.title + " - Aula r" + result.revision, "zip", result.zip);
}
