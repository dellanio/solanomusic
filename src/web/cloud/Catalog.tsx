import { useId, useLayoutEffect, useRef, useState } from "react";
import { Ellipsis, Search, Star } from "lucide-react";
import { matchItem, type LibraryItem, type Card } from "../../core/library";
import { createScore } from "../music";
import { localDamage, openLocal } from "./local";
import { MoveToTrash } from "./Trash";
import { CardActions, organizeItem, type Actions } from "./CardActions";

type Props = Omit<Actions, "item" | "folders"> & {
  busy: boolean;
  items: LibraryItem[];
  openRemote: (id: string) => Promise<void>;
  reportDamage: (id: string) => void;
};
const date = (time: number) => new Date(time).toLocaleString("pt-BR", {
  dateStyle: "short", timeStyle: "short",
});

function Thumbnail({ card }: { card: Card }) {
  const pitches = card.thumbnail;
  return (
    <svg className="score-thumb" viewBox="0 0 68 44" width="68" height="44" aria-hidden="true">
      {[12, 17, 22, 27, 32].map(y =>
        <path key={y} d={"M 3 " + y + " h 62"} stroke="currentColor" opacity={0.52} strokeWidth=".8" />)}
      {!pitches.length && <rect x="29" y="17" width="9" height="3" fill="currentColor" />}
      {pitches.map((pitch, i) => {
        const x = 7 + (i + 0.5) * 54 / pitches.length;
        const y = Math.max(9, Math.min(35, 23 - (pitch - pitches[0]!) * 1.8));
        const direction = y <= 22 ? 1 : -1;
        return (
          <g key={i} transform={"translate(" + x + " " + y + ")"}>
            <ellipse rx="2.9" ry="2" transform="rotate(-23)" fill="currentColor" />
            <path d={"M " + (-2.35 * direction) + " 0 v " + (12 * direction)} stroke="currentColor" />
          </g>
        );
      })}
    </svg>
  );
}

export function Catalog(props: Props) {
  const { items, account, openRemote, work, activeId, load, unsavedGuest } = props;
  const search = useRef<HTMLInputElement>(null);
  const searchHint = useId();
  const favoriteFilter = useRef<HTMLButtonElement>(null);
  const [returnTo, setReturnTo] = useState<"search" | { id: string; favorite: boolean } | null>(null);
  const actionId = (id: string, favorite: boolean) => searchHint + (favorite ? "-star-" : "-actions-") + id;
  // Durante a gravação o fieldset fica desabilitado. Restaurar a posição
  // só após a atualização da lista, inclusive quando o filtro retirar a obra.
  useLayoutEffect(() => {
    if (!returnTo || search.current?.matches(":disabled")) return;
    let target: HTMLElement | null = search.current;
    if (returnTo !== "search") {
      const { id, favorite } = returnTo;
      const fallback = favorite ? favoriteFilter.current : search.current;
      target = document.getElementById(actionId(id, favorite)) ?? fallback;
    }
    target?.focus({ preventScroll: true });
    target?.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "instant" });
    setReturnTo(null);
  }, [returnTo, props.busy]);

  function closeActions(id: string) {
    setReturnTo({ id, favorite: false });
    setExpanded("");
  }
  const [text, setText] = useState("");
  const [folder, setFolder] = useState<string | null>(null);
  const [favorites, setFavorites] = useState(false);
  const [expanded, setExpanded] = useState("");
  const folders = [...new Set(items.map(item => item.card.folder).filter(Boolean))]
    .sort((a, b) => a.localeCompare(b, "pt-BR"));
  const resume = (!account && items.find(item => item.id === activeId)) || items[0];
  const visible = items.filter(item => matchItem(item, { text, folder, favorites }));
  function reset() {
    setText("");
    setFolder(null);
    setFavorites(false);
    setExpanded("");
    setReturnTo("search");
  }
  async function open(item: LibraryItem) {
    if (account) await openRemote(item.id);
    else {
      if (unsavedGuest) throw new Error("Baixe sua edição pendente antes de trocar de obra.");
      try { load(openLocal(item), true); }
      catch (error) {
        if (!localDamage(item.id)) throw error;
        props.reportDamage(item.id);
      }
    }
  }
  function detach(id: string) {
    if (id !== activeId) return;
    account?.sync.detach(id);
    load(createScore("Sem título", "piano", 8), true);
  }
  return (
    <>
      <div className="catalog-filter">
        <div className="catalog-search">
          <Search size={18} aria-hidden="true" />
          <input ref={search} aria-label="Buscar partituras" aria-describedby={searchHint}
            type="search" value={text} maxLength={200} placeholder="Buscar partituras"
            onChange={e => setText(e.target.value)}
            onKeyDown={e => { if (e.key === "Enter") e.preventDefault(); }} />
          <small id={searchHint}>Título, autor, instrumento ou etiqueta</small>
        </div>
        <select aria-label="Filtrar por pasta" value={folder === null ? "*" : "=" + folder}
          onChange={e => setFolder(e.target.value === "*" ? null : e.target.value.slice(1))}>
          <option value="*">Todas as pastas</option>
          <option value="=">Sem pasta</option>
          {folder && !folders.includes(folder) && <option value={"=" + folder}>{folder}</option>}
          {folders.map(name => <option key={name} value={"=" + name}>{name}</option>)}
        </select>
        <button ref={favoriteFilter} type="button" className="outline" aria-pressed={favorites} onClick={() => setFavorites(!favorites)}>
          <Star size={16} />Favoritos
        </button>
      </div>
      {(text || favorites || folder !== null) && (
        <div className="lib-head">
          <small role="status">{visible.length === 1 ? "1 partitura" : visible.length + " partituras"}</small>
          <button type="button" onClick={reset}>Limpar filtros</button>
        </div>
      )}
      {visible.map(item => {
        const { card, id } = item;
        if (account && "damaged" in item && item.damaged) return (
          <article className="catalog-card" key={id + ":" + item.revision}>
            <button type="button" className="score-link" onClick={() => void work(() => open(item))}>
              <span>
                <b>{item.title || "Sem título"}</b>
                <small>Revisão {item.revision} · Verificar recuperação</small>
              </span>
            </button>
          </article>
        );
        const actions = { ...props, item, folders };
        const show = expanded === id;
        const source = account ? "Conta" : "Neste navegador";
        const starred = card.favorite ? "Remover dos favoritos" : "Adicionar aos favoritos";
        const last = resume === item;
        const credits = [card.composer, card.arranger].filter(Boolean).join(" · ");
        return (
          <article className="catalog-card" key={id + ":" + item.revision} aria-labelledby={"piece-" + id}>
            <button type="button" className="score-link" onClick={() => void work(() => open(item))}>
              <Thumbnail card={card} />
              <span>
                <b id={"piece-" + id}>{item.title || "Sem título"}</b>
                <small>{last && "Continuar · "}Revisão {item.revision} · {date(item.updated)}</small>
                <small>{source} · {card.folder || "Sem pasta"} · {card.meter} · {card.bars} comp.</small>
                {credits && <small>{credits}</small>}
                <small>{card.instruments.join(", ")}</small>
                {card.tags.length > 0 && <small className="library-tags">{card.tags.join(" · ")}</small>}
              </span>
            </button>
            <div className="score-tools">
              <small>{account ? "Salva na conta" : "Salva neste navegador"}</small>
              <button id={actionId(id, true)} type="button" aria-label={starred} title={starred} aria-pressed={card.favorite}
                aria-describedby={"piece-" + id}
                onClick={() => void work(async () => {
                  await organizeItem(actions, {
                    folder: card.folder, tags: card.tags, favorite: !card.favorite,
                  });
                  setReturnTo({ id, favorite: true });
                })}>
                <Star size={18} fill={card.favorite ? "currentColor" : "none"} />
              </button>
              <button id={actionId(id, false)} type="button" title="Ações da partitura" aria-label="Ações da partitura"
                aria-describedby={"piece-" + id} aria-expanded={show} onClick={() => setExpanded(show ? "" : id)}>
                <Ellipsis size={21} />
              </button>
              {(account || (show && !(unsavedGuest && activeId === id))) &&
                <MoveToTrash {...actions} detach={detach} />}
            </div>
            {show && <CardActions {...actions} close={() => closeActions(id)} />}
          </article>
        );
      })}
    </>
  );
}
