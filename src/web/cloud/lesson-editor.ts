const invalid = () => new Error("Use a mesma versão publicada do editor para preparar a aula. Recarregue a página e tente de novo.");

/** O arquivo da aula é a compilação estática. Nunca serializar a página
 * aberta ou aproveitar uma resposta personalizada para uma conta. */
function verifyEditor(source: string) {
  // O analisador fecha elementos truncados de forma automática.
  if (source.trimEnd().slice(-7).toLowerCase() !== "</html>") {
    throw new Error("Transferência incompleta do editor. Confira a rede e tente preparar a aula de novo.");
  }
  const doc = new DOMParser().parseFromString(source, "text/html");
  const root = doc.getElementById("root");
  const licenses = doc.getElementById("licencas")?.textContent;
  if (
    !root || root.textContent?.trim() !== "Preparando a pauta…" ||
    root.children.length !== 1 || root.firstElementChild?.tagName !== "P" || root.firstElementChild.childElementCount ||
    !licenses || licenses !== document.getElementById("licencas")?.textContent ||
    !doc.querySelector("script[type=module]") || !doc.querySelector("style") ||
    !doc.querySelector("template#leitor-licencas") ||
    doc.querySelector("script[src],link[href],iframe,object,img,form,.editor") ||
    doc.querySelector("body > :not(#root,#licencas,#leitor-licencas,script,style)")
  ) throw invalid();
  // Uma atualização entre a abertura da página e o preparo exige recarregar.
  // Uma sessão de login pode adicionar outros scripts à página em uso.
  for (const selector of ["script:not([src])", "style", "template#leitor-licencas"]) {
    const current = Array.from(document.querySelectorAll(selector));
    for (const part of Array.from(doc.querySelectorAll(selector))) {
      if (!current.some(item => item.isEqualNode(part))) throw invalid();
    }
  }
}

export async function publishedEditor(signal: AbortSignal) {
  const controller = new AbortController();
  const stop = () => controller.abort();
  signal.throwIfAborted();
  signal.addEventListener("abort", stop, { once: true });
  const timer = window.setTimeout(stop, 60_000);
  let bytes: Uint8Array;
  try {
    const page = await fetch(new URL("./", location.href), {
      signal: controller.signal,
      mode: "same-origin",
      redirect: "error",
      cache: "no-store",
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    if (page.status !== 200 || !/^text\/html(?:;|$)/i.test(page.headers.get("content-type") ?? "")) throw invalid();
    bytes = new Uint8Array(await page.arrayBuffer());
  } catch {
    signal.throwIfAborted();
    throw new Error("Não foi possível baixar o editor completo. Confira a rede e tente novamente.");
  } finally {
    window.clearTimeout(timer);
    signal.removeEventListener("abort", stop);
  }
  signal.throwIfAborted();
  verifyEditor(new TextDecoder("utf-8", { fatal: true }).decode(bytes));
  return bytes;
}
