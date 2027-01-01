import {AutoPanel} from "../drive/AutoPanel";
import { useEffect, useLayoutEffect, useMemo, useState, useRef, useSyncExternalStore, type ReactNode } from "react";
import {
  BookOpen,
  Check,
  ChevronRight,
  Cloud,
  CloudOff,
  Download,
  FileMusic,
  FolderOpen,
  HardDrive,
  History,
  Library,
  LogOut,
  Plus,
  RefreshCw,
  Save,
  UserRound,
} from "lucide-react";
import { type Project, writeProject } from "../../core/archive";
import { download, localCatalog } from "../storage";
import type { LibraryItem } from "../../core/library";
import { Catalog } from "./Catalog";
import { demo, uid } from "../music";
import { PrivacyPanel, TrashPanel } from "./Trash";
import { AccountData } from "./AccountData";
import { NameRevision } from "./NameRevision";
import type { Draft } from "../drafts";
import { DriveDestination } from "../drive/Destination";
import { preloadDrive, DriveChangedError, type DriveItem } from "../drive";
import { canRedirect, configured, login, loginHere, logout, type Account } from "./session";
import { ApiFailure, credits, DamagedRevision, patchSummary, type Remote, type Revision } from "./client";
import { checkpoints, inspectCheckpoints, saveCheckpoint, restoreCheckpoint, copyOf, reasons } from "./checkpoints";
import { activeKey, CatalogChangedError, damagedLocal, loadScore, localDamage } from "./local";
import { lesson, LessonSessionError } from "./lesson";

const tabs = [
  ["Biblioteca", Library],
  ["Histórico", History],
  ["Conta", UserRound],
  ["Drive", HardDrive],
] as const;
export type LibraryPage = (typeof tabs)[number][0];
const date = (t: number) => new Date(t).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
const nothing = () => null;
const noEvents = () => () => {};
export function useStatus(account: Account | null) {
  return useSyncExternalStore(account?.sync.subscribe ?? noEvents, account?.sync.snapshot ?? nothing);
}
function Action({
  children,
  run,
  accent = false,
  disabled = false,
}: {
  children: ReactNode;
  run: () => void;
  accent?: boolean;
  disabled?: boolean;
}) {
  return (
    <button type="button" className={accent ? "primary" : "outline"} disabled={disabled} onClick={run}>
      {children}
    </button>
  );
}
function Item({ text, label, run }: { text: string; label: string; run: () => void }) {
  return (
    <button className="score-link" type="button" onClick={run}>
      <FileMusic size={22} />
      <span>
        {text}
        <small>{label}</small>
      </span>
      <ChevronRight size={17} />
    </button>
  );
}
export function LibraryView({
  start,
  initialError = "",
  account,
  project,
  localSaved,
  unsavedGuest,
  savePending,
  checkGuest,
  interrupted,
  load,
  create,
  studio,
  importFile,
  help,
  onLock,
}: {
  start: LibraryPage;
  initialError?: string;
  account: Account | null;
  project: Project;
  localSaved: boolean;
  unsavedGuest: boolean;
  savePending: () => void;
  checkGuest: () => boolean;
  interrupted: boolean;
  load: (p: Project, attached?: boolean) => void;
  create: () => void;
  studio: () => void;
  importFile: () => void;
  help: () => void;
  onLock: (locked: boolean) => void;
}) {
  const [tab, setTab] = useState(start);
  const [error, setError] = useState(initialError);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [preparing, setPreparing] = useState("");
  const [expiredLesson, setExpiredLesson] = useState(false);
  const preparation = useRef<AbortController | null>(null);
  const focusSaved = useRef(false);
  const prepareButton = useRef<HTMLButtonElement>(null);
  const [cancelled, setCancelled] = useState(false);
  useEffect(() => {
    if (cancelled && !busy) prepareButton.current?.focus();
  }, [cancelled, busy]);
  useEffect(() => () => { preparation.current?.abort(); }, [account]);
  const [fetching, setFetching] = useState(false);
  const [acceptLoss, setAcceptLoss] = useState(false);
  const [remember, setRemember] = useState(false);
  const [leave, setLeave] = useState(false);
  const [reload, refresh] = useState(0);
  const [catalogReset, resetCatalog] = useState(0);
  const [failedAction, setFailedAction] = useState(0);
  const alertRef = useRef<HTMLParagraphElement>(null);
  const [scores, setScores] = useState<LibraryItem[]>([]);
  const [versions, setVersions] = useState<Revision[]>([]);
  const [recovery, setRecovery] = useState<{
    owner: Account; score: string; revision: number; good: Remote | null;
  } | null>(null);
  const [local, setLocal] = useState<ReturnType<typeof checkpoints>>([]);
  const [corruptMarks, setCorruptMarks] = useState(0);
  const [reported, reportDamage] = useState("");
  const [drafts, setDrafts] = useState<Draft[]>([]);
  const [damagedDrafts, setDamagedDrafts] = useState(0);
  const [storageFailed, setStorageFailed] = useState(false);
  const [cache, setCache] = useState<Draft[]>([]);
  const [files, setFiles] = useState<DriveItem[]>([]);
  const [changed, setChanged] = useState(false);
  const [comparison, compareFile] = useState<{
    owner: Account; file: DriveItem; external: Project; current: Remote; operationId: string; confirm: boolean;
  } | null>(null);
  const [chooseRestore, setRestore] = useState<number | null>(null);
  const lock = useRef(false);
  const sync = useStatus(account);
  const id = project.score.id;
  const drive = account?.drive;
  async function redirect() {
    if (localSaved && (localStorage.getItem(activeKey) !== id ||
        loadScore(id).score.revision !== project.score.revision))
      throw new Error("A obra mudou em outra aba. Confira a cópia local ou entre em outra janela.");
    await loginHere(remember);
  }
  const previous = account?.lastDrive(id);
  const confirmed = !!sync?.base && !sync.pending && !sync.sending;
  const plan = confirmed && tab === "Drive" ? account?.drivePlan(project, sync.base, changed) : undefined;
  const guestItems = useMemo(() => account || tab !== "Biblioteca" ? [] : localCatalog(),
    [account, tab, reload, id, project.score.revision]);
  const damagedItems = useMemo(() => {
    if (account || tab !== "Biblioteca") return [];
    const known = guestItems.filter(item => item.id !== reported).map(item => item.id);
    return damagedLocal(known).map(score => ({ score, last: checkpoints(score)[0] }));
  }, [account, tab, guestItems, reported]);
  const unavailable = (err: unknown) =>
    err instanceof DOMException && err.name === "QuotaExceededError"
      ? "Sem espaço neste navegador. Libere espaço e tente novamente."
      : err instanceof Error && err.name !== "ZodError" && err.name !== "TypeError"
      ? err.message
      : "Não foi possível concluir. Confira a conexão e tente novamente.";
  function to(next: LibraryPage) {
    setTab(next);
    setCancelled(false);
    setError("");
    setNote("");
    setLeave(false);
    setRestore(null);
    setRecovery(null);
    compareFile(null);
  }
  const again = () => refresh((n) => n + 1);
  function refreshConflict(message: string) {
    // Desmontar também a confirmação antiga antes de exibir a nova ficha.
    resetCatalog(n => n + 1);
    again();
    setError(message);
  }
  useLayoutEffect(() => {
    if (catalogReset || failedAction) alertRef.current?.focus();
  }, [catalogReset, failedAction]);
  async function work(action: () => Promise<void> | void) {
    if (lock.current) return;
    if (checkGuest()) {
      refreshConflict("A obra mudou em outra aba. Salve a cópia pendente antes de continuar.");
      return;
    }
    lock.current = true;
    setCancelled(false);
    setBusy(true);
    onLock(true);
    setError("");
    setNote("");
    try {
      await action();
    } catch (e) {
      if (e instanceof CatalogChangedError) {
        refreshConflict("A obra mudou em outra aba. Atualizamos a biblioteca. Confira a versão antes de tentar novamente.");
      } else {
        setError(unavailable(e));
        if (tab === "Biblioteca") setFailedAction(n => n + 1);
      }
      if (e instanceof DriveChangedError) setChanged(true);
    } finally {
      lock.current = false;
      setBusy(false);
      onLock(false);
    }
  }
  useEffect(() => {
    let stop = false;
    setFetching(true);
    async function read() {
      if ((tab === "Biblioteca" || tab === "Conta") && account) {
        const inspected = await account.sync.store.inspect().catch(() => null);
        if (!stop) {
          setStorageFailed(!inspected);
          setDamagedDrafts(inspected?.damaged ?? 0);
          const saved = inspected?.rows ?? [];
          setDrafts(saved.filter((d) => !!d.operation));
          const recent = new Map<string, Draft>();
          for (const d of saved)
            if (!d.operation && d.base > (recent.get(d.project.score.id)?.base ?? 0))
              recent.set(d.project.score.id, d);
          setCache(Array.from(recent.values()));
        }
        if (tab === "Conta" || stop) return;
        try {
          const list = await account.api.list();
          if (!stop) {
            setScores(list);
            setCache([]);
          }
        } catch (err) {
          if (!stop) setScores([]);
          throw err;
        }
      }
      if (tab === "Histórico") {
        if (!account) {
          const result = inspectCheckpoints(id);
          setLocal(result.rows);
          setCorruptMarks(result.damaged);
        }
        else if (sync?.base) {
          const h = await account.api.history(id);
          if (!stop) setVersions(h);
        }
      }
      if (tab === "Drive" && drive) {
        if (!drive.connected) await preloadDrive();
        else {
          const list = await drive.list();
          if (!stop) setFiles(list);
        }
      }
    }
    void read()
      .catch((e) => {
        if (!stop) setError(unavailable(e));
      })
      .finally(() => {
        if (!stop) setFetching(false);
      });
    return () => {
      stop = true;
    };
  }, [account, tab, reload, id, sync?.base, drive]);
  async function openRemote(score: string, revision?: number) {
    if (!account) return;
    account.sync.assertSwitchable();
    setRecovery(null);
    let r: Remote;
    try {
      r = await account.api.read(score, revision);
    } catch (error) {
      if (!(error instanceof DamagedRevision) || (revision && error.revision !== revision)) throw error;
      const good = await account.api.lastGood(score, error.revision);
      setRecovery({ owner: account, score, revision: error.revision, good });
      return;
    }
    await account.sync.attach(r);
    load(r.project, true);
  }
  function rescue() {
    return work(async () => download(project.score.title, "solano", await writeProject(project)));
  }
  function prepare() {
    return work(async () => {
      const controller = new AbortController();
      preparation.current = controller;
      setExpiredLesson(false);
      setPreparing("Preparando aula…");
      const revision = project.score.revision;
      try {
        await lesson(project, { account, signal: controller.signal, stage: setPreparing });
        if (!controller.signal.aborted) {
          setNote("ZIP preparado para a edição r" + revision + ". Confira o download, extraia a pasta e abra Partitura.pdf sem rede antes da aula.");
        }
      } catch (error) {
        if (controller.signal.aborted) {
          setCancelled(true);
          return;
        }
        if (error instanceof LessonSessionError) setExpiredLesson(true);
        throw error;
      } finally {
        preparation.current = null;
        setPreparing("");
      }
    });
  }
  async function inspectDrive(file: DriveItem) {
    if (!account || !drive) return;
    account.sync.assertSwitchable();
    compareFile(null);
    const external = await drive.open(file);
    const current = await account.api.read(file.scoreId).catch(error => {
      // Só a ausência confirmada permite tratar a obra como nova.
      if (error instanceof ApiFailure && error.status === 404) return null;
      throw error;
    });
    account.sync.assertSwitchable();
    if (current && (current.revision !== file.revision ||
        JSON.stringify(current.project) !== JSON.stringify(external))) {
      compareFile({ owner: account, external, file, current, operationId: uid(), confirm: false });
    } else load(copyOf(external));
  }
  function send(newFile: boolean) {
    return work(async () => {
      if (newFile) setChanged(false);
      const file = await account!.saveDrive(project, newFile);
      setNote("Cópia confirmada no Drive · " + file.name);
      setChanged(false);
      again();
    });
  }
  const unsaved = sync?.pending || sync?.sending || drafts.length > 0;
  const damaged = recovery?.owner === account ? recovery : null;
  const good = damaged?.good;
  const choice = comparison?.owner === account && drive?.connected ? comparison : null;
  return (
    <div className="library-panel">
      <nav aria-label="Seções da biblioteca" className="lib-tabs">
        {tabs.map(([name, Icon]) => (
          <button
            key={name}
            type="button"
            aria-pressed={name === tab}
            data-initial-focus={name === "Biblioteca" && name === tab ? "" : undefined}
            onClick={() => to(name)}
            disabled={busy}
          >
            <Icon size={19} />
            {name}
          </button>
        ))}
      </nav>
      <div className="lib-body" aria-busy={!preparing && (fetching || busy)}>
        {note && (
          <div className="success-message" role="status" tabIndex={-1} ref={node => {
            if (node && focusSaved.current) {
              focusSaved.current = false;
              node.focus();
            }
          }}>
            <Check size={18} />
            {note}
          </div>
        )}
        {error && <p ref={alertRef} tabIndex={-1} className="library-error" role="alert">{error}</p>}
        {sync?.error && <p role="alert">{sync.error}</p>}
        {account && storageFailed && (
          <p role="alert">Não foi possível conferir os rascunhos deste aparelho. Baixe uma cópia antes de sair.</p>
        )}
        {account && damagedDrafts > 0 && (
          <p role="alert">Rascunhos locais danificados e isolados · {damagedDrafts}. Confira as obras salvas na conta.</p>
        )}
        {busy && !preparing && <p role="status">Aguarde…</p>}
        {preparing && (
          <div className="lib-section" style={{ marginBottom: 16 }}>
            <p role="status" id="lesson-stage">{preparing}</p>
            <button type="button" className="outline" autoFocus aria-describedby="lesson-stage"
              onClick={() => preparation.current?.abort()}>
              Cancelar preparo
            </button>
          </div>
        )}
        {fetching && !busy && <p role="status">Atualizando…</p>}
        <fieldset disabled={busy}>
          {damaged && account && (
            <section className="lib-section conflict" aria-label="Recuperação de revisão">
              <strong role="alert">Revisão {damaged.revision} danificada</strong>
              <p>O original continua na conta. A recuperação cria outra obra.</p>
              {good ? (
                <>
                  <p>Última revisão íntegra · {good.revision} · {date(good.updated)} · {good.project.score.title}</p>
                  <Action accent run={() => void work(() => {
                    account.sync.assertSwitchable();
                    load(copyOf(good.project));
                  })}>Recuperar como nova obra</Action>
                  <Action run={() => void work(async () => {
                    download(good.project.score.title, "solano", await writeProject(good.project));
                  })}>Baixar revisão íntegra</Action>
                </>
              ) : <p>Não encontramos uma revisão íntegra anterior. Confira os arquivos .solano já baixados.</p>}
              <Action run={() => download("diagnostico-revisao", "json", new TextEncoder().encode(JSON.stringify({
                code: "revision_damaged", revision: damaged.revision, lastGood: good?.revision ?? null,
              })))}>Baixar diagnóstico</Action>
              <Action run={() => setRecovery(null)}>Fechar recuperação</Action>
            </section>
          )}
          {(sync?.conflict || sync?.localError) && account && (
            <div className="lib-section conflict">
              <strong>Preserve sua edição</strong>
              {sync.conflict && (
                <>
                  <p>Conta de edição · {account.email}</p>
                  <p>
                    Neste aparelho · {project.score.title} · {date(sync.localTime)}
                    <small>{credits(project)}</small>
                  </p>
                  <p>
                    Na conta · {sync.conflict.project.score.title} · revisão {sync.conflict.revision} ·{" "}
                    {date(sync.conflict.updated)}
                    <small>{credits(sync.conflict.project)}</small>
                  </p>
                  <p>{patchSummary(project, sync.conflict.project)}</p>
                </>
              )}
              <Action accent run={() => void work(async () => load(await account.sync.fork(project), true))}>
                Manter as duas versões
              </Action>
              <Action run={rescue}>
                <Download />
                Baixar minha edição
              </Action>
            </div>
          )}
          {tab === "Biblioteca" && (
            <>
              {!account && unsavedGuest && (
                <section className="lib-section conflict">
                  <h3>Edição pendente</h3>
                  <p>{project.score.title}</p>
                  <Action accent run={() => void work(() => {
                    savePending();
                    focusSaved.current = true;
                    again();
                    setNote("Edição salva neste navegador.");
                  })}>
                    <Save size={18} />Salvar edição pendente
                  </Action>
                  <Action run={rescue}><Download size={18} />Baixar edição em memória</Action>
                </section>
              )}
              <div className="pair">
                <Action accent run={create}>
                  <Plus />
                  Nova partitura
                </Action>
                <Action run={importFile}>
                  <FolderOpen />
                  Abrir .solano
                </Action>
              </div>
              <Action run={importFile}>
                <FileMusic />Importar MusicXML, MXL ou MIDI
              </Action>
              <Action run={studio} disabled={!account && unsavedGuest}>
                <FileMusic />Studio 2 · Transcrever MP3
              </Action>
              {account && !account.trusted && error && (
                <Action run={rescue}><Download size={18} />Baixar edição em memória</Action>
              )}
              {drafts.length > 0 && account && (
                <section className="lib-section">
                  <h3>Alterações pendentes</h3>
                  {drafts.map((d) => (
                    <Item
                      key={d.copyId}
                      text={d.project.score.title}
                      label={"Retomar · " + date(d.updated)}
                      run={() => void work(async () => load(await account.sync.resume(d.copyId), true))}
                    />
                  ))}
                </section>
              )}
              {cache.length > 0 && account && (
                <section className="lib-section">
                  <h3>Disponíveis neste aparelho</h3>
                  {cache.map((d) => (
                    <Item
                      key={d.copyId}
                      text={d.project.score.title}
                      label={"Abrir cópia local · revisão " + d.base}
                      run={() =>
                        void work(async () => {
                          await account.sync.attach({
                            project: d.project,
                            revision: d.base,
                            updated: d.updated,
                          });
                          load(d.project, true);
                        })
                      }
                    />
                  ))}
                </section>
              )}
              <section className="lib-section">
                <div className="lib-head">
                  <h3>{account ? "Salvas na conta" : "Salvas neste navegador"}</h3>
                  {account && (
                    <button
                      type="button"
                      aria-label="Atualizar biblioteca"
                      onClick={() => {
                        setError("");
                        again();
                      }}
                    >
                      <RefreshCw size={19} />
                    </button>
                  )}
                </div>
                {damagedItems.map(({ score, last }) => (
                  <section key={score} className="lib-section conflict">
                    <strong role="alert">Obra local danificada</strong>
                    {last ? (
                      <>
                        <p>Último marco íntegro · {date(last.updated)} · {last.project.score.title}</p>
                        <Action run={() => void work(() => {
                          if (unsavedGuest) throw new Error("Baixe a edição pendente antes de trocar de obra.");
                          if (!localDamage(score)) throw new Error("Atualize a biblioteca antes de recuperar.");
                          load(restoreCheckpoint(score, last.id));
                        })}>Recuperar marco como cópia</Action>
                      </>
                    ) : <p>Sem marco íntegro disponível. Confira os arquivos .solano já baixados.</p>}
                    <Action run={() => download("diagnostico-local", "json", new TextEncoder().encode(JSON.stringify({
                      code: "local_damaged", lastGood: last?.project.score.revision ?? null,
                    })))}>Baixar diagnóstico local</Action>
                  </section>
                ))}
                <Catalog account={account} busy={busy} reportDamage={reportDamage} items={account ? scores : guestItems}
                  key={account?.id ?? "visitante-" + catalogReset}
                  activeId={id} load={load} openRemote={openRemote} unsavedGuest={unsavedGuest}
                  work={work} notify={setNote} refresh={again}
                  update={next => setScores(rows => rows.map(row => row.id === next.id ? next : row))} />
                {!fetching && !error && !damagedItems.length && !(account ? scores : guestItems).length && (
                  <p>Crie sua primeira partitura ou abra um arquivo .solano.</p>
                )}
                <button
                  type="button"
                  onClick={() => void work(() => {
                    if (unsavedGuest) throw new Error("Baixe sua edição pendente antes de abrir o exemplo.");
                    account?.sync.assertSwitchable();
                    account?.sync.detach(id);
                    const d = demo();
                    d.score.id = uid();
                    load(d, true);
                  })}
                >
                  <BookOpen size={19} />
                  Abrir exemplo de ritmo
                </button>
              </section>
              <Action run={create}><BookOpen size={18} />Modelos</Action>
              <TrashPanel key={reload} account={account} work={work} notify={setNote} refresh={again} />
              <button type="button" className="help-link" onClick={help}>
                Atalhos e ajuda
              </button>
            </>
          )}
          {tab === "Histórico" && (
            <>
              <section className="lib-section">
                <h3>{project.score.title}</h3>
                {!account ? (
                  <>
                    <p>
                      Guarde até dez versões neste navegador. Restaurar abre uma cópia e preserva a partitura
                      atual.
                    </p>
                    <Action
                      accent
                      run={() =>
                        void work(() => {
                          saveCheckpoint(project);
                          again();
                          setNote("Versão guardada neste navegador.");
                        })
                      }
                    >
                      <History size={19} />
                      Guardar versão
                    </Action>
                    {corruptMarks > 0 && <p role="alert">Marcos danificados e isolados · {corruptMarks}.</p>}
                    {local.map((it) => (
                      <Item
                        key={it.id}
                        text={"Restaurar como cópia · " + date(it.updated)}
                        label={it.project.score.title + " · edição " + it.project.score.revision +
                          (it.reason ? " · " + reasons[it.reason] : "")}
                        run={() => void work(() => {
                          if (unsavedGuest) throw new Error("Salve a edição pendente na biblioteca antes de restaurar.");
                          const copy = restoreCheckpoint(id, it.id);
                          if (!corruptMarks) saveCheckpoint(project, "restore");
                          load(copy);
                        })}
                      />
                    ))}
                  </>
                ) : (
                  <>
                    <p>
                      {sync?.base
                        ? "A restauração cria uma revisão. Guardamos as anteriores por 30 dias. A atual e as nomeadas permanecem até você excluí-las ou remover o nome."
                        : "Salve esta obra na conta para iniciar o histórico."}
                    </p>
                    {versions.map((it) => (
                      <div key={it.revision + ":" + (it.name ?? "")} className="revision">
                        <span>
                          {it.name && <b>{it.name}</b>}
                          {it.title}
                          <small>
                            Revisão {it.revision} · {date(it.updated)}
                            {it.restoredFrom && " · Restaurada da revisão " + it.restoredFrom}
                            {it.checkpoint && " · " + reasons[it.checkpoint]}
                          </small>
                        </span>
                        <NameRevision item={it} disabled={!confirmed} save={label =>
                          work(async () => {
                            await account.api.nameRevision(id, it, sync!.base, label);
                            setNote(label ? "Nome guardado no histórico." : "Prazo de retenção atualizado.");
                            again();
                          })
                        } />
                        {it.revision === sync?.base ? (
                          <strong>Atual</strong>
                        ) : chooseRestore === it.revision ? (
                          <Action
                            accent
                            disabled={!confirmed}
                            run={() =>
                              void work(async () => {
                                const receipt = await account.restore(id, it.revision, sync!.base);
                                await openRemote(id, receipt.revision);
                              })
                            }
                          >
                            Confirmar restauração da revisão {it.revision}
                          </Action>
                        ) : (
                          <Action disabled={!confirmed} run={() => setRestore(it.revision)}>
                            Restaurar
                          </Action>
                        )}
                      </div>
                    ))}
                  </>
                )}
              </section>
            </>
          )}
          {tab === "Conta" && (
            <>
              {account ? (
                <section className="lib-section">
                  <h3>{account.email}</h3>
                  <p>
                    {account.trusted
                      ? "Aparelho pessoal. Seus rascunhos são guardados para recuperação."
                      : "Aparelho compartilhado. Rascunhos ficam apenas nesta sessão."}
                  </p>
                  {!leave ? (
                    <Action disabled={fetching} run={() => setLeave(true)}>
                      <LogOut size={18} />
                      Sair da conta
                    </Action>
                  ) : (
                    <>
                      <p>
                        {unsaved
                          ? account.trusted && sync?.localTime && !sync.localError
                            ? "Há alterações pendentes. Para retomá-las, entre novamente nesta conta e marque a opção de aparelho pessoal."
                            : "Há alterações pendentes. Sair agora pode apagar sua edição. Baixe uma cópia antes de sair."
                          : "Encerrar a sessão e fechar esta partitura?"}
                      </p>
                      {(sync?.pending || sync?.sending || storageFailed) &&
                        <Action run={rescue}>Baixar minha edição</Action>}
                      {drafts.filter(d => !sync?.pending || d.project.score.id !== id).map(d =>
                        <Action key={d.copyId} run={() => void work(async () =>
                          download(d.project.score.title, "solano", await writeProject(d.project)))}>
                          Baixar rascunho · {d.project.score.title}
                        </Action>,
                      )}
                      <div className="pair">
                        <Action run={() => setLeave(false)}>Cancelar</Action>
                        <Action accent run={() => void work(logout)}>
                          Confirmar saída
                        </Action>
                      </div>
                    </>
                  )}
                </section>
              ) : (
                <section className="lib-section">
                  <h3>{configured ? "Sua biblioteca particular" : "Modo local"}</h3>
                  {configured ? (
                    <>
                      <p>
                        Entre para salvar na sua conta. As partituras locais continuam neste navegador. Para
                        levar uma obra para a conta, baixe o arquivo .solano e abra-o após entrar.
                      </p>
                      {interrupted && (
                        <p role="alert">
                          Sessão interrompida com alterações pendentes. Entre na mesma conta sem fechar a aba
                          para retomar a edição. Se usava um aparelho pessoal, marque a opção abaixo.
                          Para dar a aula sem login, abra Partitura.pdf do pacote que já baixou.
                        </p>
                      )}
                      {unsavedGuest && (
                        <>
                          <p role="alert">
                            Esta edição ainda não foi salva. Baixe uma cópia antes de entrar.
                          </p>
                          <label className="remember">
                            <input
                              type="checkbox"
                              checked={acceptLoss}
                              onChange={(e) => setAcceptLoss(e.target.checked)}
                            />
                            Entendo que entrar fechará a edição local.
                          </label>
                        </>
                      )}
                      <label className="remember">
                        <input
                          type="checkbox"
                          checked={remember}
                          onChange={(e) => setRemember(e.target.checked)}
                        />
                        Este aparelho é pessoal. Manter sessão e rascunhos.
                      </label>
                      <Action
                        accent
                        disabled={unsavedGuest && !acceptLoss}
                        run={() => void work(() => login(remember))}
                      >
                        <UserRound size={18} />
                        Entrar com Google
                      </Action>
                      {!interrupted && !unsavedGuest && canRedirect() && (
                        <>
                          <small>Se a janela do Google não abrir, continue nesta aba.</small>
                          <Action run={() => void work(redirect)}>Entrar nesta aba</Action>
                        </>
                      )}
                      <small>O Drive só pedirá permissão se você escolher conectá-lo.</small>
                    </>
                  ) : (
                    <p>
                      O login Google ainda não está ativo neste endereço. Você pode editar, guardar versões e
                      levar o arquivo para outro aparelho.
                    </p>
                  )}
                </section>
              )}
              {account && (
                <PrivacyPanel account={account} work={work} notify={setNote} refresh={again} />
              )}
              {account && <AccountData key={account.id} account={account} work={work} notify={setNote} />}
              <section className="lib-section status-list">
                <h3>Salvamento</h3>
                <p>
                  <HardDrive />
                  Neste aparelho{" "}
                  <strong aria-live="polite" aria-atomic="true">
                    {account
                      ? sync?.localTime
                        ? account.trusted
                          ? date(sync.localTime)
                          : "Em memória"
                        : "Sem cópia"
                      : localSaved
                        ? "Salvo"
                        : "Ainda não salvo"}
                    {account && sync?.pending && (
                      <small>{sync.localError ? "Falha ao salvar neste aparelho" :
                        sync.sending ? "Enviando à conta…" : "Envio à conta pendente"}</small>
                    )}
                  </strong>
                </p>
                <p>
                  <Cloud />
                  Na conta{" "}
                  <strong>
                    {sync?.base ? "Revisão " + sync.base : account ? "Sem revisão" : "Desconectada"}
                  </strong>
                </p>
                <p>
                  <CloudOff />
                  Drive{" "}
                  <strong>
                    {previous
                      ? "Revisão " + previous.revision
                      : drive?.connected
                        ? "Sem cópia nesta sessão"
                        : "Desconectado"}
                  </strong>
                </p>
                {account && (
                  <Action
                    disabled={sync?.sending || !!sync?.conflict}
                    run={() =>
                      void work(async () => {
                        await account.sync.edit(project, true);
                        await account.sync.flush();
                        if (!account.sync.snapshot().pending) setNote("Revisão confirmada na conta.");
                      })
                    }
                  >
                    <RefreshCw size={18} />
                    {sync?.sending
                      ? "Sincronizando…"
                      : sync?.pending
                        ? "Tentar sincronizar"
                        : "Salvar na conta"}
                  </Action>
                )}
                <Action run={rescue}>
                  <Download size={18} />
                  Baixar projeto editável
                </Action>
              </section>
            </>
          )}
          {tab === "Drive" && (
            <section className="lib-section">
              <h3>Google Drive</h3>
              {!drive ? (
                <>
                  <p>
                    {account
                      ? "Este projeto ainda não tem um cliente do Drive configurado."
                      : "Para enviar uma cópia ao Drive, entre na conta e autorize o acesso aos arquivos do SolanoMusic."}
                  </p>
                  {!account && configured && (
                    <Action accent run={() => to("Conta")}>
                      Ir para a conta
                    </Action>
                  )}
                  <Action run={rescue}>
                    <Download size={17} />
                    Baixar projeto editável
                  </Action>
                </>
              ) : (
                <>
                  {drive.connected && account ? <DriveDestination key={account.id} drive={drive} email={account.email}
                    disabled={busy} onChange={again} onChoosing={setChoosing} /> :
                    <p className="drive-project-name">{account?.email} · <bdi>{drive.folder?.name ?? "Meu Drive"}</bdi></p>}
                  {account && <AutoPanel account={account} id={id} busy={busy || choosing} />}
                  {!drive.connected ? (
                    <>
                      <p>
                        O SolanoMusic pede acesso apenas aos arquivos criados ou selecionados para ele. Você
                        pode recusar e continuar editando.
                      </p>
                      <Action
                        accent
                        disabled={fetching}
                        run={() =>
                          void work(async () => {
                            await drive.connect();
                            account?.auto?.resume();
                            again();
                          })
                        }
                      >
                        Conectar Google Drive
                      </Action>
                    </>
                  ) : (
                    <>
                      {plan && sync ? <>
                        <div className="drive-project-name">
                          <small>Projeto editável · revisão {sync.base}</small>
                          <p><bdi>{plan.name}</bdi></p>
                        </div>
                        {plan.retry && <p className="drive-receipt" role="status">Envio pendente em <bdi>{plan.folder?.name ?? "Meu Drive"}</bdi>.
                          Confira a cópia anterior ou solicite outra na pasta escolhida.</p>}
                      </> : <p>Confirme uma revisão na conta antes de enviar a cópia.</p>}
                      <Action accent disabled={!plan || choosing} run={() => void send(changed)}>
                        <Save size={18} />
                        {changed ? "Criar outra cópia" : plan?.retry ? "Conferir envio anterior" : "Salvar cópia no Drive"}
                      </Action>
                      {plan?.retry && sync && <>
                        <p className="drive-project-name"><bdi>{drive.copyName(project, sync.base)}</bdi></p>
                        <Action disabled={choosing} run={() => void send(true)}>
                          Criar outra cópia nesta pasta
                        </Action>
                      </>}
                      {choice && account && (
                        <section className="lib-section conflict" aria-label="Comparar cópias">
                          <strong>A cópia do Drive difere da obra na conta</strong>
                          <p>Drive · revisão {choice.file.revision} · {choice.external.score.title}
                            <small>{credits(choice.external)}</small></p>
                          <p>Conta · revisão {choice.current.revision} · {choice.current.project.score.title}
                            <small>{credits(choice.current.project)}</small></p>
                          <p>{patchSummary(choice.external, choice.current.project, "no Drive")}</p>
                          <Action accent run={() => void work(() => {
                            account.sync.assertSwitchable();
                            load(copyOf(choice.external));
                          })}>Abrir como nova obra</Action>
                          {choice.confirm ? (
                            <>
                              <p>A versão conferida será uma nova revisão da obra. As anteriores ficam no histórico.
                                O arquivo no Drive permanece como está.</p>
                              <Action run={() => void work(async () => {
                                account.sync.assertSwitchable();
                                const receipt = await account.api.restoreDrive({
                                  base: choice.current.revision, project: choice.external, operationId: choice.operationId,
                                });
                                compareFile(null);
                                await openRemote(choice.file.scoreId, receipt.revision);
                              })}>Confirmar nova revisão na conta</Action>
                            </>
                          ) : <Action run={() => compareFile({ ...choice, confirm: true })}>Restaurar como nova revisão</Action>}
                          <Action run={() => compareFile(null)}>Cancelar comparação</Action>
                        </section>
                      )}
                      <h3>Cópias do SolanoMusic</h3>
                      {files.map((file) => (
                        <Item
                          key={file.id}
                          text={file.name}
                          label="Abrir como nova partitura"
                          run={() => void work(() => inspectDrive(file))}
                        />
                      ))}
                      <Action
                        run={() => {
                          account?.disconnect();
                          compareFile(null);
                          setFiles([]);
                          setNote("Acesso encerrado neste aparelho. Os arquivos permanecem no Drive e podem herdar as permissões da pasta.");
                        }}
                      >
                        Desconectar neste aparelho
                      </Action>
                    </>
                  )}
                </>
              )}
            </section>
          )}
          {tab === "Biblioteca" && location.protocol !== "file:" && (
            <div className="lesson">
              <button type="button" className="outline" ref={prepareButton} onClick={() => void prepare()}
                aria-describedby={cancelled ? "lesson-cancelled" : undefined}>
                <Download size={19} />
                Preparar aula offline
              </button>
              {cancelled && <small id="lesson-cancelled" role="status">Preparo cancelado. Nenhum pacote foi baixado.</small>}
              <small>
                Edição em tela · r{project.score.revision}. O ZIP inclui o editor, o projeto .solano, o PDF e as instruções.
                Esses arquivos abrem sem login. Guarde o pacote em um aparelho pessoal.
              </small>
              {account && !account.trusted && (
                <small>Em aparelho compartilhado, leve o ZIP e remova os arquivos locais ao sair.</small>
              )}
              {expiredLesson && account && configured && (
                <>
                  {unsaved && <p role="alert">Baixe sua edição em memória antes de entrar novamente.</p>}
                  {unsaved && account.trusted && <Action run={rescue}>Baixar edição em memória</Action>}
                  <Action run={() => void work(() => login(account.trusted))}>Entrar novamente</Action>
                </>
              )}
            </div>
          )}
        </fieldset>
      </div>
    </div>
  );
}
