import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { FolderOpen } from "lucide-react";
import type { DriveClient } from "./index";
import "./destination.css";

type Props = {
  drive: DriveClient;
  email: string;
  disabled?: boolean;
  automaticExports?: boolean;
  onChange?: () => void;
  onChoosing: (value: boolean) => void;
};

export function DriveDestination({ drive, email, disabled, onChange, onChoosing, automaticExports }: Props) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);
  const trigger = useRef<HTMLButtonElement>(null);
  const selection = useRef<AbortController | null>(null);
  const restore = useRef(false);
  useEffect(() => () => {
    const active = selection.current;
    selection.current = null;
    active?.abort();
    if (active) onChoosing(false);
  }, [drive, onChoosing]);
  useLayoutEffect(() => {
    if (restore.current && !busy) {
      restore.current = false;
      trigger.current?.focus({ preventScroll: true });
    }
  }, [busy]);

  async function choose() {
    if (selection.current) return;
    const control = selection.current = new AbortController();
    setBusy(true);
    onChoosing(true);
    setError(false);
    setMessage("");
    try {
      if (!drive.connected) await drive.connect();
      control.signal.throwIfAborted();
      const folder = await drive.pickFolder(control.signal);
      if (selection.current !== control) return;
      setMessage(folder ? "" : "Seleção cancelada. O destino continua o mesmo.");
    } catch (e) {
      if (selection.current !== control) return;
      setError(!control.signal.aborted);
      setMessage(control.signal.aborted ? "Seleção cancelada. O destino continua o mesmo." :
        e instanceof Error && e.name === "Error" ? e.message : "Não foi possível selecionar a pasta.");
    } finally {
      if (selection.current === control) {
        selection.current = null;
        restore.current = true;
        setBusy(false);
        onChoosing(false);
        onChange?.();
      }
    }
  }
  const folder = drive.folder;
  const fallback = automaticExports ? "SolanoMusic / Exportações" : "Meu Drive";
  return <div className="drive-destination" role="group" aria-label="Destino no Drive">
    <div className="drive-account"><span>Conta</span><bdi>{email}</bdi></div>
    <div className="drive-current"><FolderOpen size={19} aria-hidden="true" />
      <strong aria-live="polite"><bdi>{folder?.name ?? fallback}</bdi></strong>
    </div>
    <div className="drive-choices">
      {drive.canPickFolder && <button type="button" ref={trigger} className="outline"
        disabled={disabled || busy} onClick={() => void choose()}>Escolher pasta</button>}
      {busy && <button type="button" onClick={() => selection.current?.abort()}>Cancelar seleção</button>}
      {folder && !busy && <button type="button" className="outline" disabled={disabled}
        onClick={() => {
          drive.useRoot();
          setMessage("Destino alterado para " + fallback + ".");
          setError(false);
          onChange?.();
          trigger.current?.focus({ preventScroll: true });
        }}>Usar {fallback}</button>}
    </div>
    {!drive.canPickFolder && <small>O seletor de pastas ainda não está configurado neste endereço.</small>}
    <small>O arquivo pode herdar as permissões da pasta. Confira quem tem acesso antes de enviar.</small>
    {!drive.connected && <small>Conecte o Drive para enviar a cópia pronta.</small>}
    {(busy || message) && <small role={error ? "alert" : "status"}>{busy ? "Escolhendo pasta…" : message}</small>}
  </div>;
}
