import { useState } from "react";
import type { Revision } from "./client";

export function NameRevision({ item, disabled, save }: {
  item: Revision;
  disabled: boolean;
  save: (name: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(item.name ?? "");
  function edit() {
    setLabel(item.name ?? "");
    setEditing(true);
  }
  if (!editing) {
    const action = item.name ? "Renomear" : "Nomear";
    return (
      <button type="button" className="outline" disabled={disabled}
        aria-label={action + " revisão " + item.revision} onClick={edit}>{action}</button>
    );
  }
  return (
    <div className="privacy-box">
      <label>Nome da revisão {item.revision}
        <input maxLength={80} value={label} autoComplete="off" onChange={e => setLabel(e.target.value)} />
      </label>
      <button type="button" className="outline" onClick={() => setEditing(false)}>Cancelar nomeação</button>
      <button type="button" className="primary" disabled={disabled || !label.trim() || item.name === label.trim()}
        onClick={() => void save(label.trim())}>Guardar nome</button>
      {item.name && (
        <>
          <small>Ao remover o nome, uma revisão antiga poderá expirar imediatamente.
            A revisão atual continua disponível.</small>
          <button type="button" className="danger" disabled={disabled}
            onClick={() => void save("")}>Remover nome e aplicar prazo de 30 dias</button>
        </>
      )}
    </div>
  );
}
