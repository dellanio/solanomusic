import { readProject, type Project } from "../../core/archive";
import { readMidi, type MidiGrid, type MidiPreview } from "../../workers/import/midi";
import { readXml, type ImportedXml } from "../../workers/import/xml";
import { maxXmlBytes } from "../../workers/import/limits";

export type Request = { file: File; grid: MidiGrid; splitAt?: number; purpose?: "selection" };
export type Preview = MidiPreview | ImportedXml;
export type Reply =
  | { kind: "native"; project: Project }
  | { kind: "preview"; preview: Preview }
  | { kind: "error"; code: 413 | 422 | 408; message: string };

function reject(message: string, code: 413 | 422 = 422): Reply {
  return { kind: "error", code, message };
}

const legacy = new Map([
  ["enc", "Encore"], ["musx", "Finale"], ["mus", "Finale"], ["sib", "Sibelius"], ["dorico", "Dorico"],
]);

async function inspect({ file, grid, splitAt, purpose }: Request): Promise<Reply> {
  const extension = file.name.match(/\.([^.]+)$/)?.[1]?.toLowerCase() ?? "";
  if (purpose === "selection" && extension !== "solano") return reject("Escolha outro projeto .solano.");
  const source = legacy.get(extension);
  if (source) {
    return reject("Leitura direta de " + source + " (." + extension + ") indisponível. " +
      "A versão do arquivo não foi verificada. Exporte MusicXML ou MXL no programa de origem. " +
      "Se não tiver acesso, peça um MIDI para ouvir e um PDF para conferir a escrita.");
  }
  if (file.size > maxXmlBytes) return reject("Escolha um arquivo de até 8 MiB.", 413);
  if (!file.size) return reject("O arquivo está vazio.");
  const midi = extension === "mid" || extension === "midi";
  const xml = ["xml", "musicxml", "mxl"].includes(extension);
  // Downloads temporários podem não ter extensão. Só o manifesto nativo
  // validado com os arquivos e resumos corretos autoriza a reabertura direta.
  if (!midi && !xml && extension && extension !== "solano") {
    return reject("Escolha um projeto .solano, MusicXML, MXL ou MIDI.");
  }
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    if (midi || xml) {
      return { kind: "preview", preview: midi ? readMidi(bytes, grid, splitAt) : readXml(bytes) };
    }
    const native = await readProject(bytes);
    if (native.status === "unsupported") return reject(native.message);
    if (purpose !== "selection") native.project.score.id = crypto.randomUUID();
    return { kind: "native", project: native.project };
  } catch (error) {
    if (error instanceof Error && "status" in error && (error.status === 413 || error.status === 422)) {
      return reject(error.message, error.status);
    }
    if (error instanceof DOMException) return reject("Não foi possível ler o arquivo local. Selecione-o novamente.");
    return reject("Não foi possível validar o arquivo. Confira o formato ou exporte outra cópia na origem.");
  }
}

self.onmessage = async (event: MessageEvent<Request>) => {
  self.postMessage(await inspect(event.data));
};
