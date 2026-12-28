import { useState } from "react";
import { Trash2 } from "lucide-react";
import { uid } from "../music";
import type { LibraryItem } from "../../core/library";
import { discardLocal, localTrash, recoverLocal, trashLocal } from "../storage";
import type { TrashItem } from "./client";
import type { Account } from "./session";

export type Controls = {
  account: Account | null;
  work: (action: () => Promise<void>) => Promise<void>;
  notify: (message: string) => void;
  refresh: () => void;
};

export function MoveToTrash({ account, work, refresh, notify, item, detach }: Controls & {
  item: LibraryItem;
  detach: (id: string) => void;
}) {
  const [operation, setOperation] = useState("");
  const label = "Mover " + item.title + " para a lixeira";
  async function move() {
    if (!account) {
      trashLocal(item);
      notify("Partitura enviada à lixeira deste navegador por 30 dias.");
      refresh();
      detach(item.id);
      return;
    }
    account.sync.assertSwitchable();
    const drafts = await account.sync.store.list();
    if (drafts.some(d => d.operation && d.project.score.id === item.id))
      throw new Error("Retome e sincronize as edições pendentes desta obra antes de enviá-la à lixeira.");
    await account.api.moveToTrash(item, operation);
    try {
      await account.sync.forgetConfirmed(item.id);
      notify("Partitura enviada à lixeira. Você pode restaurá-la por 30 dias.");
    } finally {
      refresh();
      detach(item.id);
    }
  }
  return (
    <>
      <button type="button" className="trash-trigger" aria-label={label} title={label}
        aria-expanded={!!operation} onClick={() => setOperation(operation ? "" : uid())}>
        <Trash2 size={19} />
      </button>
      {operation && (
        <div className="privacy-box">
          <strong>Enviar “{item.title}” à lixeira?</strong>
          <p>Você pode restaurar a obra por 30 dias.
            {account ? " As exportações temporárias serão canceladas e as cópias confirmadas desta obra serão removidas deste aparelho."
              : " A obra e as versões locais continuarão ocupando espaço até a exclusão definitiva."}</p>
          <button type="button" className="outline" onClick={() => setOperation("")}>Cancelar envio</button>
          <button type="button" className="danger" onClick={() => void work(move)}>Confirmar envio à lixeira</button>
        </div>
      )}
    </>
  );
}

function TrashRow({ account, work, refresh, notify, item }: Controls & { item: TrashItem }) {
  const [operation] = useState(() => uid());
  const [confirm, setConfirm] = useState<string | null>(null);
  async function recover() {
    if (account) await account.api.restoreTrash(item, operation);
    else recoverLocal(item);
    notify("Partitura restaurada na revisão " + item.revision + ".");
    refresh();
  }
  async function discard() {
    if (confirm !== "EXCLUIR") return;
    if (account) {
      await account.api.discardTrash(item, confirm);
      await account.sync.forgetConfirmed(item.id);
    } else discardLocal(item, confirm);
    notify(account ? "Partitura excluída da conta." : "Partitura excluída deste navegador.");
    refresh();
  }
  return (
    <div className="privacy-box">
      <strong>{item.title}</strong>
      <small>Revisão {item.revision} · Recuperável até {new Date(item.expiresAt).toLocaleString("pt-BR")}</small>
      {confirm === null ? (
        <>
          <button type="button" className="outline" aria-label={"Restaurar " + item.title}
            onClick={() => void work(recover)}>Restaurar</button>
          <button type="button" className="danger" aria-label={"Excluir " + item.title + " definitivamente"}
            onClick={() => setConfirm("")}>Excluir definitivamente</button>
        </>
      ) : (
        <>
          <label>Digite EXCLUIR para apagar esta obra e seu histórico {account ? "da conta" : "deste navegador"}. Essa ação é irreversível.
            <input autoComplete="off" value={confirm} onChange={e => setConfirm(e.target.value)} />
          </label>
          <button type="button" className="outline" onClick={() => setConfirm(null)}>Cancelar exclusão</button>
          <button type="button" className="danger" disabled={confirm !== "EXCLUIR"}
            onClick={() => void work(discard)}>Confirmar exclusão definitiva</button>
        </>
      )}
    </div>
  );
}

export function TrashPanel(props: Controls) {
  const [rows, setRows] = useState<TrashItem[] | null>(null);
  async function toggle() {
    setRows(rows !== null ? null : props.account ? await props.account.api.trashList() : localTrash());
  }
  return (
    <section className="lib-section">
      <button type="button" className="outline" aria-expanded={rows !== null}
        onClick={() => void props.work(toggle)}><Trash2 size={18} />Lixeira</button>
      {rows !== null && (
        <>
          <p>A restauração fica disponível por 30 dias. Depois disso, o descarte dos arquivos
            ocorre em lotes ao consultar a biblioteca.</p>
          {!rows.length && <small>A lixeira está vazia.</small>}
          {rows.map(item => <TrashRow {...props} item={item} key={item.trashId} />)}
        </>
      )}
    </section>
  );
}

export function PrivacyPanel({ account, work, notify, refresh }: Controls & { account: Account }) {
  const [confirm, setConfirm] = useState(false);
  async function clear() {
    const count = await account.sync.forgetConfirmed();
    setConfirm(false);
    refresh();
    notify("Limpeza concluída. Cópias removidas neste aparelho em sua sessão atual — " + count + ".");
  }
  return (
    <section className="lib-section">
      <h3>Privacidade e armazenamento</h3>
      <p>As partituras da conta são privadas. As exportações temporárias ficam disponíveis por até 24 horas.</p>
      <p>Limpar as cópias confirmadas preserva a obra aberta, as alterações pendentes e os arquivos da conta.
        A próxima edição pode criar outra cópia local.</p>
      {!confirm ? (
        <button type="button" className="outline" onClick={() => setConfirm(true)}>Limpar cópias confirmadas</button>
      ) : (
        <div className="privacy-box">
          <p>Você precisará de internet para reabrir as partituras salvas na conta.</p>
          <button type="button" className="outline" onClick={() => setConfirm(false)}>Cancelar limpeza</button>
          <button type="button" className="danger" onClick={() => void work(clear)}>Confirmar limpeza neste aparelho</button>
        </div>
      )}
      <small>Os downloads, o Google Drive e outros aparelhos mantêm suas próprias cópias.
        Exclua-as em cada local. A lixeira não oferece recuperação de backups externos.</small>
    </section>
  );
}
