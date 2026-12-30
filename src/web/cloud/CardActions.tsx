import { useId, useLayoutEffect, useRef, useState } from "react";
import { Download, FolderInput, Pencil, Copy } from "lucide-react";
import { writeProject, type Project } from "../../core/archive";
import { placement, type LibraryItem, type Placement } from "../../core/library";
import { download, organizeLocal, renameLocal, selectedLocal } from "../storage";
import { copyOf } from "./checkpoints";
import { uid } from "../music";
import type { Controls } from "./Trash";

export type Actions = Controls & {
  item: LibraryItem;
  activeId: string;
  folders: string[];
  unsavedGuest: boolean;
  load: (project: Project, attached?: boolean) => void;
  update: (item: LibraryItem) => void;
};

export async function organizeItem(props: Actions, fields: Placement) {
  const { account, item } = props;
  const result = placement.safeParse(fields);
  if (!result.success)
    throw new Error("Use um nome de pasta sem barras e até 16 etiquetas diferentes de até 48 caracteres.");
  if (account) props.update(await account.api.organize(item, result.data));
  else {
    organizeLocal(item, result.data);
    props.refresh();
  }
}

export function CardActions(props: Actions & { close: () => void }) {
  const { item, account, work, load, refresh, notify, close, activeId, unsavedGuest } = props;
  const [action, setAction] = useState<"menu" | "organize" | "rename">("menu");
  const [folder, setFolder] = useState(item.card.folder);
  const [tags, setTags] = useState(item.card.tags.join(", "));
  const [title, setTitle] = useState(item.title);
  const help = useId();
  const folderInput = useRef<HTMLInputElement>(null);
  const tagsInput = useRef<HTMLInputElement>(null);
  const [invalid, setInvalid] = useState<{ field: "folder" | "tags" } | null>(null);
  useLayoutEffect(() => {
    if (!invalid) return;
    const input = invalid.field === "folder" ? folderInput.current : tagsInput.current;
    input?.focus();
    input?.scrollIntoView({ block: "center", behavior: "instant" });
  }, [invalid]);
  // O WebKit pode rolar a lista até o campo focado só no quadro seguinte.
  // Mostrar o campo junto com o foco, como já ocorre ao corrigir a organização.
  const form = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (action !== "menu") form.current?.querySelector("input")?.scrollIntoView({ block: "nearest", behavior: "instant" });
  }, [action]);
  const pending = useRef<{ name: string; operationId: string } | null>(null);

  async function source() {
    return account ? (await account.api.read(item.id, item.revision)).project : selectedLocal(item);
  }
  async function exportFile() {
    const project = await source();
    download(project.score.title, "solano", await writeProject(project));
  }
  function check() {
    if (account) account.sync.assertSwitchable();
    else if (unsavedGuest) throw new Error("Baixe sua edição pendente antes de trocar de obra.");
  }
  async function duplicate() {
    check();
    const project = copyOf(await source());
    check();
    load(project);
  }
  function move() {
    const result = placement.safeParse({
      folder, favorite: item.card.favorite, tags: tags.split(",").map(s => s.trim()).filter(Boolean),
    });
    if (!result.success) {
      const field = result.error.issues[0]?.path[0] === "folder" ? "folder" : "tags";
      setInvalid({ field });
      return;
    }
    void work(async () => {
      await organizeItem(props, result.data);
      notify("Organização guardada.");
      close();
    });
  }
  async function rename() {
    const next = title.trim();
    if (!next || next === item.title) return;
    if (activeId === item.id) check();
    let project: Project;
    if (account) {
      project = await source();
      project.score.title = next;
      project.score.revision++;
      if (pending.current?.name !== next) pending.current = { name: next, operationId: uid() };
      const receipt = await account.api.append({
        base: item.revision, operationId: pending.current.operationId, project,
      });
      if (activeId === item.id) await account.sync.attach({ project, ...receipt });
      else {
        await account.sync.forgetConfirmed(item.id);
        // Aplicar a revisão confirmada antes de devolver o foco. A releitura
        // da conta pode demorar e o filtro já pode excluir o novo título.
        props.update({ ...item, title: next, ...receipt });
      }
    } else project = renameLocal(item, next);
    if (activeId === item.id) load(project, true);
    else {
      refresh();
      close();
      notify("Título atualizado.");
    }
  }
  if (action === "menu") return (
    <div className="score-actions">
      <button type="button" onClick={() => setAction("rename")}><Pencil />Renomear</button>
      <button type="button" onClick={() => setAction("organize")}><FolderInput />Mover e etiquetar</button>
      <button type="button" onClick={() => void work(duplicate)}><Copy />Duplicar</button>
      <button type="button" onClick={() => void work(exportFile)}><Download />Baixar .solano</button>
    </div>
  );
  return (
    <div ref={form} className="privacy-box">
      {action === "rename" ? (
        <>
          <label>Nome da partitura
            <input autoFocus maxLength={1024} value={title} onChange={e => setTitle(e.target.value)} />
          </label>
          <button className="primary" type="button" disabled={!title.trim() || title.trim() === item.title}
            onClick={() => void work(rename)}>Guardar título</button>
        </>
      ) : (
        <>
          <label>Pasta
            <input ref={folderInput} autoFocus value={folder} maxLength={64} list={"pastas-" + item.id}
              aria-describedby={help} aria-invalid={invalid?.field === "folder" || undefined}
              onChange={e => { setFolder(e.target.value); setInvalid(null); }} />
          </label>
          <datalist id={"pastas-" + item.id}>
            {props.folders.map(name => <option key={name} value={name} />)}
          </datalist>
          {invalid?.field === "folder" ? (
            <p role="alert" id={help}>Use um nome de pasta sem barras. Evite nomes formados apenas por um ou dois pontos.</p>
          ) : (
            <small id={help}>Digite uma pasta ou escolha uma com partituras. Deixe em branco para tirar da pasta.</small>
          )}
          <label>Etiquetas separadas por vírgula
            <input ref={tagsInput} value={tags} maxLength={800}
              aria-invalid={invalid?.field === "tags" || undefined}
              aria-describedby={invalid?.field === "tags" ? help + "-tags" : undefined}
              onChange={e => { setTags(e.target.value); setInvalid(null); }} />
          </label>
          {invalid?.field === "tags" && (
            <p role="alert" id={help + "-tags"}>Use até 16 etiquetas diferentes, com até 48 caracteres cada.</p>
          )}
          <button className="primary" type="button" onClick={move}>Guardar organização</button>
        </>
      )}
      <button className="outline" type="button" onClick={close}>Cancelar alteração</button>
    </div>
  );
}
