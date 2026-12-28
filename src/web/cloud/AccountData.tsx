import { useEffect, useRef, useState } from "react";
import { Download } from "lucide-react";
import { download } from "../storage";
import type { Volume } from "./portability";
import { DamagedDraftsError, type Account } from "./session";

type Props = {
  account: Account;
  work: (action: () => Promise<void>) => Promise<void>;
  notify: (message: string) => void;
};

export function AccountData({ account, work, notify }: Props) {
  const [confirm, setConfirm] = useState<string | null>(null);
  const [next, setNext] = useState(0);
  const [discardDamaged, allowDiscard] = useState<boolean | null>(null);
  async function close() {
    try {
      await account.closeAccount(confirm ?? "", discardDamaged === true);
    } catch (error) {
      if (error instanceof DamagedDraftsError) allowDiscard(false);
      throw error;
    }
  }
  const current = useRef<AsyncGenerator<Volume> | null>(null);
  useEffect(() => () => {
    void current.current?.return(undefined);
    current.current = null;
  }, [account]);
  async function save() {
    const iterator = current.current ??= account.api.dataVolumes(account.sync.store);
    try {
      const part = await iterator.next();
      if (current.current !== iterator || part.done) return;
      const { bytes, more, number } = part.value;
      download("SolanoMusic - meus dados " + number, "zip", bytes);
      if (more) {
        setNext(number + 1);
        notify("Volume " + number + " gerado. Baixe o próximo para completar sua cópia.");
        return;
      }
      notify("Cópia gerada. Confira " + (number === 1 ? "o arquivo ZIP" : "os " + number + " volumes ZIP") +
        " nos downloads.");
    } catch (error) {
      current.current = null;
      setNext(0);
      await iterator.return(undefined);
      throw error;
    }
    current.current = null;
    setNext(0);
    await iterator.return(undefined);
  }

  return (
    <section className="lib-section">
      <h3>Meus dados</h3>
      <p>O ZIP inclui os dados da conta, revisões disponíveis em .solano, edições pendentes
        desta sessão e a lista da lixeira. Restaure uma obra da lixeira para incluir seu arquivo.</p>
      <button type="button" className="outline" onClick={() => void work(save)}>
        <Download size={18} />{next ? "Baixar volume " + next : "Baixar meus dados"}
      </button>
      <small>O arquivo contém dados particulares. Guarde-o em um local seguro.
        Corrija títulos e autoria no editor. Para atualizar seu e-mail, use a conta Google.</small>
      {confirm === null ? (
        <button type="button" className="danger" disabled={!!next} onClick={() => setConfirm("")}>
          Encerrar minha conta
        </button>
      ) : (
        <div className="privacy-box">
          <strong>Encerrar a conta SolanoMusic?</strong>
          <p>O encerramento remove suas obras, histórico, lixeira, exportações temporárias e o acesso ao
            SolanoMusic. As cópias locais desta conta neste navegador também serão apagadas. Baixe seus
            dados antes de continuar. O encerramento é irreversível.</p>
          <p>Sua conta Google, o Drive, os downloads e outros aparelhos permanecem sob seu controle.
            O prazo de retenção de backups externos ainda depende de definição operacional.</p>
          <label>Digite ENCERRAR para confirmar
            <input value={confirm} autoComplete="off" onChange={e => setConfirm(e.target.value)} />
          </label>
          {discardDamaged !== null && <label className="flag">
            <input type="checkbox" checked={discardDamaged} onChange={e => allowDiscard(e.target.checked)} />
            Entendo que os rascunhos danificados serão apagados sem recuperação.
          </label>}
          <button type="button" className="outline" onClick={() => {
            allowDiscard(null);
            setConfirm(null);
          }}>Cancelar encerramento</button>
          <button type="button" className="danger" disabled={confirm !== "ENCERRAR" || !!next || discardDamaged === false}
            onClick={() => void work(close)}>
            Confirmar e entrar novamente
          </button>
        </div>
      )}
    </section>
  );
}
