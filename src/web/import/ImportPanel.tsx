import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Download, FileMusic } from "lucide-react";
import type { Project } from "../../core/archive";
import type { MidiGrid } from "../../workers/import/midi";
import type { Preview, Reply, Request } from "./reader.worker";
import Reader from "./reader.worker?worker&inline";
import { Review } from "./Review";
import "./import.css";

type Props = { file: File; onAccept: (project: Project) => void; onCancel: () => void };
type Reading = { file: File; grid: MidiGrid; response: Reply };

function download(name: string, blob: Blob) {
  const link = document.createElement("a");
  const url = URL.createObjectURL(blob);
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function report(file: File, preview: Preview) {
  const midi = preview.format === "midi" ? {
    ppq: preview.ppq, grid: preview.grid, alternatives: preview.alternatives, tracks: preview.tracks,
  } : {};
  const data = { format: preview.format, version: preview.version, ...preview.report, ...midi };
  const json = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
  download(file.name + ".relatorio.json", json);
}

export function ImportPanel({ file, onAccept, onCancel }: Props) {
  const [grid, setGrid] = useState<MidiGrid>(16);
  const [reading, setReading] = useState<Reading | null>(null);
  const response = reading?.file === file && reading.grid === grid ? reading.response : null;
  const cancel = useRef<() => void>(() => {});
  const accept = useRef(onAccept);
  const panel = useRef<HTMLDivElement>(null);
  const restoreGrid = useRef<File | null>(null);
  useEffect(() => { accept.current = onAccept; }, [onAccept]);

  useLayoutEffect(() => {
    if (!response || restoreGrid.current !== file) return;
    restoreGrid.current = null;
    // O seletor sai da árvore durante a releitura. Se a pessoa usou Tab
    // enquanto aguardava, respeitar o novo destino.
    const active = document.activeElement;
    if (!active || active === document.body || active === panel.current?.closest("dialog")) {
      panel.current?.querySelector<HTMLSelectElement>(".import-midi select")?.focus();
    }
  }, [response, file]);

  useEffect(() => {
    // Um worker descartável por tentativa. Fechar o diálogo, trocar a
    // quantização ou exceder o prazo também interrompe um parser síncrono.
    let worker: Worker | undefined;
    let closed = false;
    function stop() {
      closed = true;
      window.clearTimeout(timer);
      worker?.terminate();
      worker = undefined;
    }
    function finish(reply: Reply) {
      if (closed) return;
      stop();
      setReading({ file, grid, response: reply });
      if (reply.kind === "native") accept.current(reply.project);
    }
    function unavailable() {
      finish({ kind: "error", code: 422, message: "Falha na leitura local. Reabra o arquivo neste navegador." });
    }
    const timer = window.setTimeout(() => finish({
      kind: "error", code: 408, message: "O tempo de leitura excedeu 15 segundos. Tente um trecho menor.",
    }), 15000);
    cancel.current = stop;
    try {
      worker = new Reader({ name: "Importação local" });
      worker.onmessage = (event: MessageEvent<Reply>) => finish(event.data);
      worker.onerror = event => { event.preventDefault(); unavailable(); };
      worker.onmessageerror = unavailable;
      worker.postMessage({ file, grid } satisfies Request);
    } catch {
      unavailable();
    }
    return stop;
  }, [file, grid]);

  const size = file.size < 1024 ? file.size + " bytes" :
    (file.size / 1024).toLocaleString("pt-BR", { maximumFractionDigits: 1 }) + " KiB";
  return <div className="import-panel" ref={panel}>
    <div className="import-scroll">
      <div className="import-file">
        <FileMusic size={20} aria-hidden="true" />
        <bdi>{file.name}</bdi>
        <small>{size}</small>
      </div>
      {!response && <p role="status">Lendo o arquivo neste dispositivo…</p>}
      {response?.kind === "error" && <div role="alert" className="import-loss">
        <strong>Leitura interrompida · {response.code}</strong>
        <p>{response.message}</p>
      </div>}
      {response?.kind === "native" && <p role="status">Projeto conferido. Abrindo uma cópia…</p>}
      {response?.kind === "preview" && <Review preview={response.preview}
        change={value => { restoreGrid.current = file; setReading(null); setGrid(value); }} />}
      <div className="import-original">
        <p>{response?.kind === "preview" ? "A cópia será uma nova partitura. " : ""}
          O arquivo original permanece no dispositivo.</p>
        <div>
          <button type="button" className="outline" onClick={() =>
            download(file.name, file.slice(0, file.size, "application/octet-stream"))}>
            <Download size={17} />Baixar original
          </button>
          {response?.kind === "preview" && <button type="button" className="outline"
            onClick={() => report(file, response.preview)}>
            <Download size={17} />Baixar relatório
          </button>}
        </div>
      </div>
    </div>
    <div className="modal-actions">
      <button type="button" onClick={() => { cancel.current(); onCancel(); }}>Cancelar</button>
      {response?.kind === "preview" && <button type="button" className="primary"
        onClick={() => onAccept(response.preview.project)}>Abrir cópia</button>}
    </div>
  </div>;
}
