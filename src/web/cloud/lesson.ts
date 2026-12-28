import { zipSync, strToU8 } from "fflate";
import { type Project, writeProject } from "../../core/archive";
import { download } from "../storage";

export async function lesson(p: Project) {
  const bytes = await writeProject(p);
  // Só empacotar o HTML inicial da compilação, nunca o DOM de uma sessão aberta.
  const page = await fetch(new URL("./", location.href), {
    redirect: "error",
    cache: "no-store",
    credentials: "same-origin",
  });
  if (!page.ok) throw new Error("Não foi possível baixar o editor. Use a cópia .solano.");
  const html = await page.text();
  const doc = new DOMParser().parseFromString(html, "text/html");
  if (
    !doc.getElementById("licencas") ||
    !doc.getElementById("root") ||
    doc.querySelector("script[src]") ||
    !doc.querySelector("script[type=module]") ||
    doc.querySelector(".editor")
  )
    throw new Error("Use a versão publicada para preparar a aula.");
  const text =
    "SolanoMusic • Aula offline\n\nExtraia a pasta, abra SolanoMusic.html no navegador e clique em SolanoMusic no alto da tela. Escolha Abrir .solano e selecione a partitura desta pasta. Para guardar as mudanças use Exportar e Projeto editável.\n\nEsta cópia independe de login. Guarde-a em um aparelho pessoal e importe o arquivo atualizado na biblioteca quando tiver internet.";
  const zip = zipSync(
    { "SolanoMusic.html": strToU8(html), "Partitura.solano": bytes, "Como abrir.txt": strToU8(text) },
    { level: 1 },
  );
  download(p.score.title + " - Aula", "zip", zip);
}
