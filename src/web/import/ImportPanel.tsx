import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { Download, FileMusic } from "lucide-react";
import type { Project } from "../../core/archive";
import type { MidiGrid } from "../../workers/import/midi";
import type { Reply, Request } from "./reader.worker";
import Reader from "./reader.worker?worker&inline";
import { Review } from "./Review";
import "./import.css";

type Props = { file: File; onAccept: (project: Project) => void; onCancel: () => void };
type Options = { grid: MidiGrid; splitAt?: number };
type Reading = { file: File; options: Options; response: Reply };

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

function report(file: File, response: Exclude<Reply, { kind: "native" }>, options: Options) {
  const preview = response.kind === "preview" ? response.preview : null;
  const midi = preview?.format === "midi" ? {
    ppq: preview.ppq, ...options, alternatives: preview.alternatives, tracks: preview.tracks,
  } : {};
  const data = response.kind === "error" ? {
    status: "interrupted", code: response.code, bytes: file.size, message: response.message,
    ...(/\.midi?$/i.test(file.name) ? options : {}),
  } : {
    format: response.preview.format, version: response.preview.version, ...response.preview.report, ...midi,
  };
  const totalBars = preview?.report.parts.reduce((sum, p) => sum + p.measures.length, 0) ?? 0;
  const json = new Blob([JSON.stringify(data, null, totalBars > 1000 ? 0 : 2)], { type: "application/json" });
  download(file.name + ".relatorio.json", json);
}

export function ImportPanel({ file, onAccept, onCancel }: Props) {
  const [options, setOptions] = useState<Options>({ grid: 16 });
  const [reading, setReading] = useState<Reading | null>(null);
  const response = reading?.file === file && reading.options === options ? reading.response : null;
  const cancel = useRef<() => void>(() => {});
  const accept = useRef(onAccept);
  const panel = useRef<HTMLDivElement>(null);
  const restore = useRef<{ file: File; field: "grid" | "hands" } | null>(null);
  const [previous, setPrevious] = useState<{ file: File; options: Options } | null>(null);
  const prior = previous?.file === file ? previous.options : null;
  function change(grid: MidiGrid, splitAt?: number) {
    restore.current = { file, field: grid !== options.grid ? "grid" : "hands" };
    if (response?.kind === "preview") setPrevious({ file, options });
    setReading(null);
    setOptions({ grid, ...(splitAt !== undefined ? { splitAt } : {}) });
  }
  useEffect(() => { accept.current = onAccept; }, [onAccept]);

  useLayoutEffect(() => {
    if (!response || restore.current?.file !== file) return;
    const field = restore.current.field;
    restore.current = null;
    // O seletor sai da árvore durante a releitura. Se a pessoa usou Tab
    // enquanto aguardava, respeitar o novo destino.
    const active = document.activeElement;
    if (!active || active === document.body || active === panel.current?.closest("dialog")) {
      panel.current?.querySelector<HTMLElement>('[data-midi="' + field + '"], [data-retry]')?.focus();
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
      setReading({ file, options, response: reply });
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
      worker.postMessage({ file, ...options } satisfies Request);
    } catch {
      unavailable();
    }
    return stop;
  }, [file, options]);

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
        {prior && <button type="button" data-retry onClick={() => change(prior.grid, prior.splitAt)}>
          Voltar à prévia anterior
        </button>}
      </div>}
      {response?.kind === "native" && <p role="status">Projeto conferido. Abrindo uma cópia…</p>}
      {response?.kind === "preview" && <Review preview={response.preview} change={change} />}
      <div className="import-original">
        <p>{response?.kind === "preview" ? "A cópia será uma nova partitura. " : ""}
          O arquivo original permanece no dispositivo.</p>
        <div>
          <button type="button" className="outline" onClick={() =>
            download(file.name, file.slice(0, file.size, "application/octet-stream"))}>
            <Download size={17} />Baixar original
          </button>
          {response && response.kind !== "native" && <button type="button" className="outline"
            onClick={() => report(file, response, options)}>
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
