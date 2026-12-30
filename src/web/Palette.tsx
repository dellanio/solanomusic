import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type CSSProperties,
  type KeyboardEvent,
  type PointerEvent,
} from "react";
import {
  ChevronLeft,
  GripVertical,
  Music2,
  PanelLeft,
  PanelRight,
  Pin,
  PinOff,
  RotateCcw,
  Search,
  Star,
  TextCursorInput,
  X,
} from "lucide-react";
import {
  byId,
  categories,
  commands,
  restGlyphs,
  searchCommands,
  type Category,
  type Command,
} from "./catalog";
import { commandScope, visibleKey, type KeyConfig } from "./input/shortcuts";
import { withVisible } from "./accessibleName";
import { startSymbol } from "./input/symbolDrag";
import type { Placement, Point, Workspace } from "./input/workspace";
import "./palette.css";

export type PaletteRequest = {
  tab: string;
  seq: number;
  focus?: "tab" | "position";
  term?: string;
};

type PaletteProps = {
  desk: Workspace;
  active: string[];
  keys: KeyConfig;
  recent: readonly string[];
  onClearRecent: () => void;
  onCommand: (item: Command) => void;
  onClose: () => void;
  searchRequest: number;
  tabRequest?: PaletteRequest;
  secondary?: boolean;
};

type Bounds = { width: number; height: number; panelWidth: number; panelHeight: number };

const edge = 24;
const phone = "(max-width: 920px)";
const favoritesKey = "solanomusic.palette.favorites";
const changeFavorites = "solanomusic:palette-favorites";

export function placePalette(point: Point, bounds: Bounds, snap: boolean): Placement {
  const right = bounds.width - bounds.panelWidth;
  if (snap && point.x <= edge) return "left";
  if (snap && point.x >= right - edge) return "right";
  return {
    x: Math.max(8, Math.min(right - 8, point.x)),
    y: Math.max(8, Math.min(bounds.height - bounds.panelHeight - 8, point.y)),
  };
}

function readPreference(key: string) {
  try {
    return JSON.parse(localStorage.getItem(key) ?? "null");
  } catch {
    return null;
  }
}

function writePreference(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* O painel continua utilizável sem acesso ao armazenamento. */
  }
}

function readFavorites(): string[] {
  const value = readPreference(favoritesKey);
  return Array.isArray(value) ? value.filter((id) => byId.has(id)) : [];
}

function usePlacement(secondary: boolean, desk: Workspace) {
  const home: "left" | "right" = secondary ? "right" : "left";
  const saved = secondary ? desk.secondary : desk.primary;
  const panel = useRef<HTMLElement>(null);
  const [placement, setPlacement] = useState<Placement>(saved);
  const [pending, setPending] = useState<Point>();
  const drag = useRef<{ offset: Point; pointerId: number } | null>(null);

  function bounds(): Bounds {
    return {
      width: window.innerWidth,
      height: window.innerHeight,
      panelWidth: panel.current!.offsetWidth,
      panelHeight: panel.current!.offsetHeight,
    };
  }
  function commit(next: Placement) {
    if (typeof next!=="string") {
      const selection = document.querySelector(".workspace .staff-selection line")?.getBoundingClientRect();
      const b=bounds();
      if (selection && next.x<selection.right+12 && next.x+b.panelWidth>selection.left-12 &&
        next.y<selection.bottom+8 && next.y+b.panelHeight>selection.top-8) {
        const left=selection.left-b.panelWidth-16;
        const right=selection.right+16;
        if(left>=8 || right+b.panelWidth<b.width-8) {
          const x=left>=8 && (right+b.panelWidth>=b.width-8 || Math.abs(left-next.x)<Math.abs(right-next.x)) ? left : right;
          next={...next,x};
        }
      }
    }
    setPlacement(next);
    setPending(undefined);
    drag.current = null;
    desk.position(secondary, next);
  }
  function cancel() {
    setPending(undefined);
    drag.current = null;
  }
  function unpin() {
    const box = panel.current!.getBoundingClientRect();
    commit(placePalette({ x: box.left, y: box.top }, bounds(), false));
  }

  useLayoutEffect(() => {
    cancel();
    setPlacement(typeof saved === "string" || desk.mobile ? saved : placePalette(saved,bounds(),false));
  },[saved,desk.mobile]);
  useLayoutEffect(() => {
    function reclamp() {
      if (window.matchMedia(phone).matches) return;
      const b = bounds();
      setPlacement((p) => (typeof p === "string" ? p : placePalette(p, b, false)));
    }
    function resize() {
      cancel();
      reclamp();
    }
    const observer = new ResizeObserver(reclamp);
    observer.observe(panel.current!);
    window.addEventListener("resize", resize);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", resize);
    };
  }, []);

  function moveStart(event: PointerEvent<HTMLButtonElement>) {
    if (!event.isPrimary || event.button !== 0 || window.matchMedia(phone).matches) return;
    const box = panel.current!.getBoundingClientRect();
    event.currentTarget.focus();
    event.currentTarget.setPointerCapture(event.pointerId);
    drag.current = {
      offset: { x: event.clientX - box.left, y: event.clientY - box.top },
      pointerId: event.pointerId,
    };
  }
  function move(event: PointerEvent<HTMLButtonElement>, done: boolean) {
    const handle = drag.current;
    if (!handle || handle.pointerId !== event.pointerId) return;
    const point = { x: event.clientX - handle.offset.x, y: event.clientY - handle.offset.y };
    if (done) {
      if (pending) commit(placePalette(point, bounds(), true));
      else cancel();
    } else setPending(placePalette(point, bounds(), false) as Point);
  }
  function moveKey(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === "Enter" && pending) {
      event.preventDefault();
      event.stopPropagation();
      commit(placePalette(pending, bounds(), true));
      return;
    }
    const keys: Record<string, Point> = {
      ArrowLeft: { x: -1, y: 0 },
      ArrowRight: { x: 1, y: 0 },
      ArrowUp: { x: 0, y: -1 },
      ArrowDown: { x: 0, y: 1 },
    };
    const direction = keys[event.key];
    if (!direction) return;
    event.preventDefault();
    event.stopPropagation();
    const box = panel.current!.getBoundingClientRect();
    const step = event.shiftKey ? 40 : 10;
    setPending(
      placePalette(
        {
          x: box.left + direction.x * step,
          y: box.top + direction.y * step,
        },
        bounds(),
        false,
      ) as Point,
    );
  }

  const current = pending ?? placement;
  const style: CSSProperties =
    typeof current === "string" ? {} : { left: current.x, top: current.y, right: "auto" };
  const edgePreview = pending && placePalette(pending, bounds(), true);
  return {
    panel,
    placement,
    style,
    pending,
    cancel,
    commit,
    unpin,
    moveStart,
    move,
    moveKey,
    home,
    snapping: typeof edgePreview === "string" ? edgePreview : undefined,
  };
}

const tabIcons: Partial<Record<Category, string>> = {
  Sinais: "\uE4C0",
  Dinâmica: "\uE52D",
  Pauta: "\uE050",
  Forma: "\uE041",
  Técnica: "\uE610",
};

// No SVG a caixa da fonte Bravura inteira é bem maior que o desenho do símbolo.
// Medimos somente a tinta de cada glifo para centralizá-lo no botão.
let ruler: CanvasRenderingContext2D | null;
function Glyph({ glyph }: { glyph: string }) {
  const ref = useRef<SVGTextElement>(null);
  const musical = /^[\uE000-\uF8FF]/.test(glyph);
  useLayoutEffect(() => {
    const text = ref.current;
    if (!text) return;
    function center() {
      if (!text?.isConnected) return;
      ruler ??= document.createElement("canvas").getContext("2d");
      if (!ruler) return;
      ruler.font = "40px Bravura";
      const {
        actualBoundingBoxLeft: l,
        actualBoundingBoxRight: r,
        actualBoundingBoxAscent: a,
        actualBoundingBoxDescent: d,
      } = ruler.measureText(glyph);
      const scale = Math.min(1, 32 / (a + d), 38 / (l + r));
      text.setAttribute("transform", `scale(${scale}) translate(${(l - r) / 2} ${(a - d) / 2})`);
    }
    center();
    void document.fonts?.ready.then(center);
  }, [glyph]);

  if (!musical)
    return (
      <span className="pa-text" aria-hidden="true">
        {glyph}
      </span>
    );
  return (
    <svg className="pa-symbol" viewBox="-21 -18 42 36" aria-hidden="true">
      <text ref={ref} fontSize={40} fontFamily="Bravura" fill="currentColor">
        {glyph}
      </text>
    </svg>
  );
}

function TabIcon({ name }: { name: Category }) {
  if (name === "Favoritos") return <Star size={17} />;
  if (name === "Notas") return <Music2 size={17} />;
  if (name === "Texto") return <TextCursorInput size={17} />;
  return <Glyph glyph={tabIcons[name]!} />;
}

function toolLabel(tool: Command, rest: boolean) {
  return rest && tool.kind === "duration" ? "Pausa de " + tool.label.toLowerCase() : tool.label;
}

function toolGlyph(tool: Command, rest: boolean) {
  return rest && tool.kind === "duration" ? restGlyphs[tool.value]! : tool.glyph;
}

function ToolIcon({ tool, rest }: { tool: Command; rest: boolean }) {
  if (tool.id === "tie" || tool.id === "slur") {
    const slur = tool.id === "slur";
    return (
      <svg viewBox="0 0 40 36" className="pa-symbol" aria-hidden="true" fill="currentColor">
        <ellipse cx="9" cy="23" rx="4.8" ry="3.3" transform="rotate(-22 9 23)" />
        <path d="M13 22V6" stroke="currentColor" strokeWidth="1.3" />
        <g transform={slur ? "translate(0 -5)" : undefined}>
          <ellipse cx="30" cy="23" rx="4.8" ry="3.3" transform="rotate(-22 30 23)" />
          <path d="M34 22V6" stroke="currentColor" strokeWidth="1.3" />
        </g>
        <path d={slur ? "M7 27Q20 40 32 22Q20 35 7 27" : "M9 27Q20 37 30 27Q20 33 9 27"} />
      </svg>
    );
  }
  if (tool.id === "action-triplet" || tool.id === "volta1" || tool.id === "volta2") {
    const triplet = tool.id === "action-triplet";
    return (
      <svg viewBox="0 0 40 36" className="pa-symbol" aria-hidden="true" fill="currentColor">
        <path
          d={triplet ? "M4 23V16H12M28 16H36V23" : "M5 24V7H36"}
          stroke="currentColor"
          strokeWidth="1.5"
          fill="none"
        />
        <text
          x={triplet ? 20 : 19}
          y={triplet ? 22 : 26}
          textAnchor="middle"
          fontSize="16"
          fontWeight="650"
        >
          {triplet ? "3" : tool.glyph}
        </text>
      </svg>
    );
  }
  return <Glyph glyph={toolGlyph(tool, rest)} />;
}

function grouped(items: Command[]) {
  const groups = new Map<string, Command[]>();
  for (const item of items) {
    if (!groups.has(item.group)) groups.set(item.group, []);
    groups.get(item.group)!.push(item);
  }
  return [...groups];
}
const groups = new Map(
  categories.map((name) => [name, grouped(commands.filter((c) => c.category === name))]),
);

export function Palette({
  desk,
  active,
  keys,
  recent,
  onClearRecent,
  onCommand,
  onClose,
  searchRequest,
  secondary = false,
  tabRequest,
}: PaletteProps) {
  const id = useId();
  const pos = usePlacement(secondary,desk);
  const [tab, setTab] = useState<Category>(secondary ? "Sinais" : "Notas");
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [positionMenu, setPositionMenu] = useState(false);
  const [favorites, setFavorites] = useState(readFavorites);
  const [favoriteMessage, setFavoriteMessage] = useState("");
  const [preview, setPreview] = useState<Command>();
  const restoreFavorite = useRef<{ index: number; star: boolean } | null>(null);
  const scroll = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const searchButton = useRef<HTMLButtonElement>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const pinButton = useRef<HTMLButtonElement>(null);
  const rest = active.includes("mode-rest");

  useLayoutEffect(() => {
    // Ao mudar de largura, as opções são substituídas e o pegador desaparece.
    // A passagem da segunda paleta para a primeira fica a cargo do editor.
    if (positionMenu) {
      setPositionMenu(false);
      if (!secondary) pinButton.current?.focus();
    }
  }, [desk.mobile]);

  function changeTab(next: Category) {
    setSearching(false);
    setPositionMenu(false);
    setPreview(undefined);
    setTab(next);
    scroll.current?.scrollTo(0, 0);
  }
  function openSearch() {
    setPositionMenu(false);
    setQuery("");
    setSearching(true);
    input.current?.focus();
  }
  function closeSearch() {
    setSearching(false);
    setPreview(undefined);
    searchButton.current?.focus();
  }

  useEffect(() => {
    if (searchRequest > 0) openSearch();
  }, [searchRequest]);
  useLayoutEffect(() => {
    if (searching) input.current?.focus();
    scroll.current?.scrollTo(0, 0);
  }, [searching, query]);
  useLayoutEffect(() => {
    const next=categories.find(name=>name===tabRequest?.tab);
    if (!next) return;
    if (tabRequest?.term!==undefined) {
      setTab(next);
      setPositionMenu(false);
      setQuery(tabRequest.term);
      setSearching(true);
      input.current?.focus();
    } else {
      changeTab(next);
      if (tabRequest?.focus === "position") pinButton.current?.focus();
      else if (tabRequest?.focus === "tab") {
        const focusTab=()=>{
          const button=tabs.current?.querySelectorAll("button")[categories.indexOf(next)];
          button?.focus({preventScroll:true});
          button?.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"});
        };
        if(tabs.current) focusTab();
        else requestAnimationFrame(focusTab);
      }
    }
  },[tabRequest?.seq,tabRequest?.tab,tabRequest?.term,tabRequest?.focus]);
  useEffect(() => {
    const sync = (event: Event) => setFavorites((event as CustomEvent<string[]>).detail);
    window.addEventListener(changeFavorites, sync);
    return () => window.removeEventListener(changeFavorites, sync);
  }, []);

  function selectedTab() {
    return tabs.current?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
  }

  useLayoutEffect(() => {
    // Só a paleta que iniciou a remoção deve mover o foco.
    const target = restoreFavorite.current;
    if (!target) return;
    restoreFavorite.current = null;
    const column = target.star ? ".pa-star" : ".pa-tool";
    const list = scroll.current?.querySelectorAll<HTMLButtonElement>(column);
    const next = list?.[Math.min(target.index, favorites.length - 1)];
    (next ?? selectedTab())?.focus();
  }, [favorites]);

  function toggleFavorite(item: Command) {
    const ids = favorites.includes(item.id)
      ? favorites.filter((x) => x !== item.id)
      : [...favorites, item.id];
    if (!searching && tab === "Favoritos") {
      restoreFavorite.current = {
        index: favorites.indexOf(item.id),
        star: !!document.activeElement?.matches(".pa-star"),
      };
    }
    writePreference(favoritesKey, ids);
    window.dispatchEvent(new CustomEvent(changeFavorites, { detail: ids }));
    setFavoriteMessage((ids.includes(item.id) ? "Adicionado aos favoritos · " : "Removido dos favoritos · ") + item.label);
    if (tab === "Favoritos") setPreview(undefined);
  }

  function run(item: Command) {
    if (searching) closeSearch();
    setPreview(item);
    onCommand(item);
  }
  function tabKeys(event: KeyboardEvent<HTMLButtonElement>, current: number) {
    const dest: Record<string, number> = {
      ArrowRight: current + 1,
      ArrowLeft: current - 1,
      ArrowUp: current - 4,
      ArrowDown: current + 4,
      Home: 0,
      End: categories.length - 1,
    };
    const index = dest[event.key];
    if (index === undefined) return;
    const next = (index + categories.length) % categories.length;
    changeTab(categories[next]!);
    tabs.current?.querySelectorAll("button")[next]?.focus();
    event.preventDefault();
    event.stopPropagation();
  }
  function positionKeys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
    event.preventDefault();
    event.stopPropagation();
    const options = [...event.currentTarget.querySelectorAll<HTMLButtonElement>("button:enabled")];
    const current = options.indexOf(event.target as HTMLButtonElement);
    const step = event.key === "ArrowDown" ? 1 : -1;
    options[(current + step + options.length) % options.length]?.focus();
  }
  function panelKey(event: KeyboardEvent) {
    // Ao voltar ao campo, a primeira tecla não apaga a consulta nem a nota.
    if (searching && !(event.target instanceof HTMLInputElement) &&
        (event.key === "Delete" || event.key === "Backspace")) {
      event.preventDefault();
      event.stopPropagation();
      input.current?.focus();
      return;
    }
    if (event.key !== "Escape") {
      if (!event.altKey && !event.ctrlKey && !event.metaKey && event.target instanceof Element) {
        const erase = event.key === "Delete" || event.key === "Backspace";
        const managing = event.target.closest(".pa-position, .pa-pin, .pa-grip, .pa-star");
        // As figuras mantêm os atalhos de escrita após a aplicação.
        const inFavorites = !searching && tab === "Favoritos" && event.target.closest(".pa-result, .pa-tabs");
        if (managing || (erase && inFavorites)) {
          if (erase || event.key.startsWith("Arrow")) event.preventDefault();
          event.stopPropagation();
        }
      }
      return;
    }
    event.stopPropagation();
    if (pos.pending) pos.cancel();
    else if (positionMenu) {
      setPositionMenu(false);
      pinButton.current?.focus();
    } else if (searching) closeSearch();
    else onClose();
  }
  function navigateResults(event: KeyboardEvent<HTMLDivElement>) {
    if ((!searching && tab !== "Favoritos") || event.nativeEvent.isComposing) return;
    // Completar o termo sem disparar os atalhos musicais. Espaço ativa o botão.
    if (searching && !event.altKey && !event.ctrlKey && !event.metaKey && event.key.length === 1 && event.key !== " ") {
      event.preventDefault();
      event.stopPropagation();
      const letter = event.key;
      setQuery(previous => previous + letter);
      return;
    }
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
    event.preventDefault();
    event.stopPropagation();
    const button = event.target as HTMLButtonElement;
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      const column = event.key === "ArrowLeft" ? ".pa-tool" : ".pa-star";
      button.closest(".pa-result")?.querySelector<HTMLButtonElement>(column)?.focus();
      return;
    }
    const column = button.matches(".pa-star") ? ".pa-star" : ".pa-tool";
    const list = [...event.currentTarget.querySelectorAll<HTMLButtonElement>(column)];
    const current = list.indexOf(button);
    if (event.key === "ArrowUp" && current <= 0) (searching ? input.current : selectedTab())?.focus();
    else list[current + (event.key === "ArrowUp" ? -1 : 1)]?.focus();
  }

  function favoriteButton(item: Command) {
    const saved = favorites.includes(item.id);
    const name = (saved ? "Remover dos favoritos" : "Adicionar aos favoritos") + " · " + item.label;
    return (
      <button
        type="button"
        className="pa-icon pa-star"
        aria-label={name}
        title={name}
        aria-pressed={saved}
        onClick={() => toggleFavorite(item)}
      >
        <Star size={17} fill={saved ? "currentColor" : "none"} />
      </button>
    );
  }

  function button(item: Command, detailed = false) {
    const title = toolLabel(item, rest);
    const key=visibleKey(keys,item.id);
    const pressed = active.includes(item.id);
    // Na busca, o próprio texto da linha forma o nome. Fora dela, o nome traz a
    // ação e as letras ou os números desenhados. Os sinais musicais não entram.
    const drawn = item.id === "action-triplet" ? "3" : item.kind === "clef" && item.value === "alto" ? "3" :
      item.kind === "clef" && item.value === "tenor" ? "4" : toolGlyph(item, rest);
    const showIcon = !detailed || (!["action", "text", "mode"].includes(item.kind) &&
      toolGlyph(item, rest).toLowerCase() !== title.toLowerCase());
    return (
      <button
        key={item.id}
        type="button"
        className="pa-tool"
        draggable
        aria-pressed={item.kind === "action" || item.kind === "text" ? undefined : pressed}
        aria-label={detailed ? undefined : withVisible(title, drawn)}
        data-command={item.id}
        data-kind={item.kind}
        title={key?title+" · "+key:title}
        aria-keyshortcuts={key}
        onDragStart={event => startSymbol(item,event.dataTransfer)}
        onKeyDown={event => {
          if (event.key !== "Enter" || !event.altKey || event.ctrlKey || event.metaKey ||
              event.shiftKey || event.nativeEvent.isComposing) return;
          event.preventDefault();
          event.stopPropagation();
          if (!event.repeat) toggleFavorite(item);
        }}
        onClick={(event) => (event.altKey ? toggleFavorite(item) : run(item))}
        onMouseEnter={() => setPreview(item)}
        onFocus={() => setPreview(item)}
      >
        {showIcon && <ToolIcon tool={item} rest={rest} />}
        {item.kind === "clef" && ["alto", "tenor"].includes(item.value) && (
          <small aria-hidden="true">{item.value === "alto" ? 3 : 4}</small>
        )}
        {detailed && <span className="pa-description">
          {title}
          <span className="pa-scope">{commandScope(item)}{item.aliases && " · "+item.aliases}</span>
        </span>}
        {detailed && key && <kbd aria-hidden="true">{key}</kbd>}
      </button>
    );
  }

  const favoritesList = favorites.map((k) => byId.get(k)!);
  const recentTools = searching && !query.trim()
    ? recent.map(id => byId.get(id)).filter((item): item is Command => !!item)
    : [];
  const rows = searching
    ? [...recentTools, ...searchCommands(query).filter(item => !recentTools.includes(item))]
    : favoritesList;
  const resultRow = (item: Command) => (
    <div className="pa-result" key={item.id}>
      {button(item, true)}
      {favoriteButton(item)}
    </div>
  );
  const firstActive = commands.find(
    (c) => c.category === tab && active.includes(c.id) && c.kind !== "mode",
  );
  const featured =
    preview ?? firstActive ?? (tab === "Favoritos" ? favoritesList[0] : groups.get(tab)?.[0]?.[1][0]);

  const detail = !searching && tab !== "Favoritos" && featured && (
    <div className="pa-detail">
      <span>
        {pos.pending
          ? pos.snapping === "left"
            ? "Encaixar à esquerda"
            : pos.snapping === "right"
              ? "Encaixar à direita"
              : "Enter confirma · Esc cancela"
          : toolLabel(featured, rest)}
        {!pos.pending && visibleKey(keys,featured.id) && <kbd>{visibleKey(keys,featured.id)}</kbd>}
      </span>
      {favoriteButton(featured)}
    </div>
  );

  return (
    <aside
      ref={pos.panel}
      data-palette={secondary ? "secondary" : "primary"}
      data-tab={tab}
      hidden={secondary && desk.mobile}
      aria-label={secondary ? "Paleta adicional" : "Paleta de escrita"}
      className="sm-palette"
      data-side={typeof pos.placement === "string" ? pos.placement : "free"}
      data-moving={!!pos.pending}
      data-snap={pos.snapping}
      style={pos.style}
      onKeyDown={panelKey}
      onBlur={(event) => {
        const next = event.relatedTarget;
        if (!event.currentTarget.contains(next) || (next && !next.closest(".pa-pin, .pa-position"))) {
          setPositionMenu(false);
        }
      }}
    >
      <div className="pa-header">
        <button
          type="button"
          className="pa-grip"
          aria-label={withVisible("Mover paleta", secondary ? "Símbolos" : "Escrita")}
          title="Mover paleta · Setas para mover, Enter confirma e Esc cancela"
          onPointerDown={pos.moveStart}
          onPointerMove={(event) => pos.move(event, false)}
          onPointerUp={(event) => pos.move(event, true)}
          onPointerCancel={pos.cancel}
          onKeyDown={pos.moveKey}
          onBlur={event => {
            pos.cancel();
            if (!secondary && !event.relatedTarget && window.matchMedia(phone).matches) {
              pinButton.current?.focus();
            }
          }}
        >
          <GripVertical size={18} />
          <span>{secondary ? "Símbolos" : "Escrita"}</span>
        </button>
        <span className="pa-mobile-title">{secondary ? "Símbolos" : "Escrita"}</span>
        <button
          type="button"
          ref={searchButton}
          aria-label="Buscar símbolos"
          className="pa-icon"
          title="Buscar símbolos (Ctrl + K)"
          aria-expanded={searching}
          onClick={searching ? closeSearch : openSearch}
        >
          <Search size={19} />
        </button>
        <button
          type="button"
          ref={pinButton}
          aria-label="Posição da paleta"
          className="pa-icon pa-pin"
          title="Posição da paleta"
          aria-expanded={positionMenu}
          onClick={() => setPositionMenu(!positionMenu)}
        >
          <Pin size={18} fill={typeof pos.placement === "string" ? "currentColor" : "none"} />
        </button>
        {positionMenu && (
          <div className="pa-position" role="group" aria-label="Posição" onKeyDown={positionKeys}>
            {desk.mobile ? (<>
              <button type="button" onClick={()=>{
                desk.toggleTray();
                setPositionMenu(false);
                pinButton.current?.focus();
              }}>{desk.shortTray?"Mais espaço para os símbolos":"Mais espaço para a pauta"}</button>
              <button type="button" onClick={()=>{
                desk.flipTray();
                setPositionMenu(false);
                pinButton.current?.focus();
              }}>{desk.above?"Abaixo da pauta":"Acima da pauta"}</button>
            </>) : (["left", "right", "free", "reset"] as const).map((side) => (
              <button
                key={side}
                type="button"
                disabled={side === "free" && typeof pos.placement !== "string"}
                onClick={() => {
                  if (side === "free") pos.unpin();
                  else pos.commit(side === "reset" ? pos.home : side);
                  setPositionMenu(false);
                  pinButton.current?.focus();
                }}
              >
                {side === "left" ? (
                  <>
                    <PanelLeft size={16} /> Fixar à esquerda
                  </>
                ) : side === "right" ? (
                  <>
                    <PanelRight size={16} /> Fixar à direita
                  </>
                ) : side === "free" ? (
                  <>
                    <PinOff size={16} /> Soltar paleta
                  </>
                ) : (
                  <>
                    <RotateCcw size={16} /> Restaurar posição
                  </>
                )}
              </button>
            ))}
            <button type="button" onClick={()=>{
              desk.reset();
              setPositionMenu(false);
              pinButton.current?.focus();
            }}><RotateCcw size={16}/>Restaurar espaço de trabalho</button>
          </div>
        )}
        <button
          type="button"
          aria-label="Fechar paleta"
          className="pa-icon"
          title="Fechar paleta"
          onClick={onClose}
        >
          <X size={20} />
        </button>
      </div>
      {searching ? (
        <div className="pa-search">
          <button type="button" className="pa-icon" aria-label="Voltar às abas" onClick={closeSearch}>
            <ChevronLeft size={19} />
          </button>
          <input
            ref={input}
            type="search"
            placeholder="Nome ou símbolo"
            aria-label="Pesquisar símbolo"
            value={query}
            onFocus={() => setPositionMenu(false)}
            onChange={(event) => setQuery(event.currentTarget.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter" && rows[0]) {
                event.preventDefault();
                run(rows[0]);
              }
              if (event.key === "ArrowDown") {
                event.preventDefault();
                scroll.current?.querySelector<HTMLButtonElement>(".pa-tool")?.focus();
              }
            }}
          />
        </div>
      ) : (
        <div ref={tabs} className="pa-tabs" role="tablist" aria-label="Ferramentas da partitura">
          {categories.map((name, i) => (
            <button
              type="button"
              key={name}
              role="tab"
              title={secondary ? name : name + " · Alt + " + (i + 1)}
              aria-keyshortcuts={secondary ? undefined : "Alt+" + (i + 1)}
              aria-selected={tab === name}
              aria-controls={id}
              id={id + i}
              tabIndex={tab === name ? 0 : -1}
              onKeyDown={(event) => tabKeys(event, i)}
              onClick={() => changeTab(name)}
            >
              <TabIcon name={name} />
              <span>{name}</span>
            </button>
          ))}
        </div>
      )}
      <div
        ref={scroll}
        className="pa-content"
        id={id}
        role={searching ? "region" : "tabpanel"}
        onKeyDown={navigateResults}
        aria-labelledby={!searching ? id + categories.indexOf(tab) : undefined}
        aria-label={searching ? "Resultados da busca" : undefined}
      >
        {searching || tab === "Favoritos" ? (
          <>
            {rows.length === 0 && (
              <p className="pa-empty" role="status">
                {searching
                  ? "Nenhum símbolo encontrado. Tente outro nome."
                  : "Use a estrela ao lado do nome de um símbolo para guardá-lo aqui."}
              </p>
            )}
            {recentTools.length > 0 && (
              <div role="group" aria-label="Usados agora" className="pa-recent">
                <div className="pa-recent-header">
                  <strong>Usados agora</strong>
                  <button type="button" aria-label="Limpar recentes" onClick={() => {
                    onClearRecent();
                    input.current?.focus();
                  }}>Limpar</button>
                </div>
                {recentTools.map(resultRow)}
              </div>
            )}
            {rows.slice(recentTools.length).map(resultRow)}
          </>
        ) : (
          groups.get(tab)!.map(([group, items]) => (
            <div key={group} role="group" aria-label={group} className="pa-group" data-group={group}>
              {tab !== "Notas" && <div className="pa-label">{group}</div>}
              <div className="pa-grid">
                {group === "Voz" && <span className="pa-voice">Voz</span>}
                {items.map((item) => button(item))}
              </div>
            </div>
          ))
        )}
      </div>
      {detail}
      <span className="sr-only" role="status">{favoriteMessage}</span>
    </aside>
  );
}
