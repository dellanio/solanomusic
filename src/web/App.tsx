import { Studio } from "./Studio";
import {driveLabel, useAuto} from "./drive/AutoPanel";
import { checkPositions } from "../core/indications";
import { LibraryView, type LibraryPage, useStatus } from "./cloud/Library";
import type { Account } from "./cloud/session";
import { copyTitle, saveCheckpoint, structureChanged } from "./cloud/checkpoints";
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type CSSProperties } from "react";
import { flushSync } from "react-dom";
import {
  Cloud,
  ChevronDown,
  CircleHelp,
  Download,
  FilePlus2,
  FileText,
  Guitar,
  KeyboardMusic,
  Library,
  Minus,
  Music2,
  Pause,
  Plus,
  Redo2,
  Save,
  Search,
  SkipBack,
  SlidersVertical,
  Undo2,
  X,
  PenLine,
  MonitorCheck,
  Keyboard,
} from "lucide-react";
import { useDelivery } from "./export/useDelivery";
import { ExportPanel } from "./export/ExportPanel";
import type { ProofIssue, ProofView } from "./export/checkProof";
import { ImportPanel } from "./import/ImportPanel";
import { parseProject, type Project } from "../core/archive";
import { compare, sum, type Fraction } from "../core/time";
import { previewSpan, writeSpan } from "../core/overbar";
import { SpanFields, type SpanChoice } from "./structure/Span";
import { describePosition, playbackPosition } from "./input/musicalPosition";
import { pasteRegion, writePosition } from "./revision";
import { Transpose, transposeForm } from "./ensemble/Transpose";
import { ChordFields, applyChord } from "./lyrics/ChordFields";
import { LyricFields, applyLyrics } from "./lyrics/LyricFields";
import { addPickup, setPickup } from "../core/pickup";
import { withVisible } from "./accessibleName";
import { categories, commands, byId, type Command } from "./catalog";
import { Palette, type PaletteRequest } from "./Palette";
import { useWorkspace } from "./input/workspace";
import type { StaffProps } from "./Staff";
import { staffs, partFor } from "../core/model";
import { Players, updatePlayers } from "./ensemble/Players";
import { CourseTuning, updateCourses } from "./ensemble/Courses";
import { Percussion, submitPercussion } from "./ensemble/Percussion";
import { Mixer, defaultRehearsal, readRehearsal } from "./ensemble/Mixer";
import { fitTab, movePart } from "./ensemble/formation";
import { toggleChordPitch } from "./ensemble/tablature";
import { Measures } from "./structure/Measures";
import { measureNumber } from "../core/measures";
import { ensureVoice } from "../core/voices";
import { setTuplet } from "../core/groups";
import { TupletFields } from "./structure/Tuplet";
import { Region } from "./structure/Region";
import { PositionFields, readPosition } from "./structure/Position";
import { Pulse, pulseAt, applyPulse } from "./ensemble/Pulse";
import { Indication } from "./ensemble/Indication";
import { placeIndication } from "../layout/positions";
import { LayoutSettings, updateLayout } from "./ensemble/LayoutSettings";
import { checkRange } from "../core/instruments/profile";
import { canCrossStaff, setCrossStaff } from "../core/instruments/cross-staff";
import { keyFor, applyOverride, layoutFor } from "../layout/part";
import { pageViews } from "./pageViews";
import { ScoreSheet } from "./ScoreSheet";
import { createFromPreset, modelKey, readModels } from "./library/newScore";
import { NewScoreFields } from "./library/NewScoreFields";
import { exercises, renameExercise } from "../core/exercises";
import { selectRange } from "./input/selection";
import { KeySettings } from "./input/KeySettings";
import { loadKeys, originalKey, resolveKey, visibleKey } from "./input/shortcuts";
import { EventInspector } from "./input/EventInspector";
import { PlayerAssignments } from "./ensemble/PlayerAssignments";
import { EntryTools, type EntryMode } from "./input/EntryTools";
import { addWrittenPitch, previewAnchor, suggestedPitch, writingKey } from "./input/writing";
import { PitchPreview } from "./input/PitchPreview";
import { degree } from "./input/scale";
import { Keyboard as MidiKeyboard } from "./input/Keyboard";
import { stepInput } from "./input/midi";
import { Polyphony } from "./ensemble/Polyphony";
import { Exercises } from "./sheet/Exercises";
import { instrumentFor, staffOf } from "./music";
import { initial, library, save } from "./storage";
import { assertLocalRevision, LocalConflictError, localConflict } from "./cloud/local";
import {
  allEvents,
  demo,
  locate,
  uid,
  validate,
} from "./music";
import { defaults, duration, edit, notesOf, checkTies, selectedPosition, startAt, type Input, type Position } from "./edit";
import { Transport, usePlayer } from "./audio/Transport";

const titles = {
  library: "Minhas partituras",
  import: "Importar partitura",
  create: "Nova partitura",
  instruments: "Instrumentos",
  assignments: "Músicos e trocas",
  mixer: "Mixagem",
  midi: "Entrada MIDI",
  tuning: "Afinação e TAB",
  hit: "Mapa de percussão",
  measures: "Estrutura dos compassos",
  region: "Editar região",
  polyphony: "Filtrar e fundir vozes",
  events: "Eventos e propriedades",
  position: "Posição na partitura",
  span: "Conferir duração",
  tuplet: "Quiáltera personalizada",
  settings: "Página e exercícios",
  rename: "Título da partitura",
  renameExercise: "Título do exercício",
  heading: "Cabeçalho",
  tempo: "Andamento",
  transpose: "Transpor",
  rehearsal: "Marca de ensaio",
  text: "Texto livre",
  lyric: "Letra",
  chord: "Cifra",
  pickup: "Anacruse",
  export: "Exportar",
  help: "Atalhos de escrita",
  pitch: "Inserir nota",
  addPitch: "Formar acorde",
};
type Panel = keyof typeof titles;
type Snapshot = { p: Project; pos: Position };

function Modal({
  title,
  close,
  children,
  submit,
  onEdit,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  submit: (data: FormData) => void;
  onEdit: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useLayoutEffect(() => {
    const d = ref.current!;
    const trigger = document.activeElement;
    d.showModal();
    // A busca fica depois das ações de arquivo. Começar nela pode deixar
    // a importação fora do ciclo de Tab quando o navegador retoma o diálogo.
    const field = d.querySelector<HTMLElement>("[data-initial-focus]") ??
      d.querySelector<HTMLElement>(".pitch-preview, input:not([type=hidden]), textarea, select");
    field?.focus();
    const preview = field?.matches(".pitch-preview");
    function finish() {
      d.close();
      if (preview && document.activeElement !== document.body) return;
      if (trigger instanceof HTMLElement && trigger.isConnected && !trigger.closest("dialog"))
        trigger.focus({preventScroll:true});
    }
    return () => {
      if (!preview) return finish();
      // Fechar a prévia ainda montada força o navegador a restaurar o foco
      // na pauta antiga. Aguarde a remoção e respeite o novo destino do cursor.
      queueMicrotask(() => {
        if (!d.isConnected) finish();
      });
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onFocusCapture={event=>{
        const field=event.target;
        if (!(field instanceof HTMLElement) || field.closest(".modal-actions")) return;
        const box=field.getBoundingClientRect();
        const actions=event.currentTarget.querySelector<HTMLElement>(".modal-actions");
        if (!actions) return;
        const heading=event.currentTarget.querySelector<HTMLElement>(".modal-heading");
        const obscured=heading && !heading.contains(field) && getComputedStyle(heading).position==="sticky" &&
          box.top < heading.getBoundingClientRect().bottom+4;
        if (obscured || box.bottom+8 > actions.getBoundingClientRect().top)
          field.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"});
      }}
      onCancel={(event) => {
        event.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <form
        onInput={onEdit}
        onSubmit={(e) => {
          e.preventDefault();
          submit(new FormData(e.currentTarget));
        }}
      >
        <div className="modal-heading">
          <h2>{title}</h2>
          <button type="button" aria-label="Fechar" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </form>
    </dialog>
  );
}
function Logo() {
  return (
    <svg width="37" height="43" viewBox="0 0 40 48" aria-hidden="true">
      <path
        fill="currentColor"
        d="M30 11c-5-12-12 1-13 12-2 12-2 22-11 22-8 0-6-11 1-11 2 0 4 1 4 3 2-4 2-11 4-18C17 7 21 0 30 2c7 2 5 11 0 9Z"
      />
      <path
        fill="currentColor"
        d="M23 10c-2 10 11 9 12 18 2 9-11 15-15 10-4-6 4-11 9-8 1 1 2 2 1 4 10-8-16-12-7-24Z"
      />
    </svg>
  );
}
function Tool({
  name,
  click,
  children,
  disabled = false,
  cls = "",
}: {
  name: string;
  click: () => void;
  children: ReactNode;
  disabled?: boolean;
  cls?: string;
}) {
  return (
    <button type="button" className={cls} aria-label={name} title={name} onClick={click} disabled={disabled}>
      {children}
    </button>
  );
}
const cursorAt = (p: Project) => startAt(p, p.score.id === "aula-ritmo" && p.score.revision === 0);
const message = (error: unknown) =>
  error instanceof Error && error.name !== "ZodError"
    ? error.message
    : "Confira o formato e os valores informados.";

export function App({ account, interrupted, loginMessage = "" }: {
  account: Account | null; interrupted: boolean; loginMessage?: string;
}) {
  const sync = useStatus(account);
  const auto = useAuto(account);
  const locked = useRef(false);
  const [libraryPage, setLibraryPage] = useState<LibraryPage>(interrupted || loginMessage ? "Conta" : "Biblioteca");
  function shelf(page: LibraryPage = "Biblioteca") {
    checkGuest();
    setLibraryPage(page);
    open("library");
  }
  const [state, setState] = useState<Snapshot>(() => {
    const p = account ? demo() : initial();
    if (account) p.score.id = uid();
    return { p, pos: cursorAt(p) };
  });
  const { p, pos } = state;
  // A leitura da vista muda a prova de impressão, sem criar outra revisão na conta.
  const [readView,setReadView] = useState<Project["layouts"]["view"]|null>(null);
  const display = useMemo<Project>(() => !readView || readView===p.layouts.view ? p :
    { ...p, layouts:{...p.layouts,view:readView} }, [p,readView]);
  const past = useRef<Snapshot[]>([]),
    future = useRef<Snapshot[]>([]);
  const [panel, setPanel] = useState<Panel | null>(account || interrupted || loginMessage ? "library" : null);
  const [returnNotice, setReturnNotice] = useState(loginMessage);
  const [issue, setIssue] = useState("");
  const [toast, setToast] = useState("");
  const timer = useRef(0);
  const [input, setInput] = useState(defaults);
  const [keyConfig,setKeyConfig]=useState(loadKeys);
  const [entryMode,setEntryMode]=useState<EntryMode>("write");
  const [firstTouch,setFirstTouch]=useState<Position|null>(null);
  const extension=useRef<{anchor:Position;tip:Position}|null>(null);
  const readingAt=useRef<Position|null>(pos);
  function mode(value:EntryMode) {
    readingAt.current=null;
    extension.current=null;
    setFirstTouch(null);
    setEntryMode(value);
  }
  const [span,setSpan]=useState<SpanChoice|null>(null);
  const [recent, setRecent] = useState<string[]>([]);
  const [palette, showPalette] = useState(true),
    [second, setSecond] = useState(false);
  const [search, setSearch] = useState(0);
  const [requestedTab, requestTab] = useState<PaletteRequest>({ tab: "", seq: 0 });
  const [continuous,setContinuous]=useState(false);
  const [printing, setPrinting] = useState(false);
  const [width, setWidth] = useState(window.innerWidth);
  const [zoom, setZoom] = useState(100);
  const [pitch, setPitch] = useState(60);
  const [byDegree, setByDegree] = useState(false);
  const [volume, setVolume] = useState(0.55);
  const [rehearsal,setRehearsal] = useState(defaultRehearsal);
  const dirtyGuest = useRef(false);
  const [saved, setSaved] = useState(() => !account && library().some((item) => item.id === p.score.id));
  const [source,setSource] = useState<File | null>(null);
  const [studio,setStudio]=useState(false);
  function openStudio(){
    if(!account && dirtyGuest.current) {
      shelf();
      return;
    }
    stop();
    open(null);
    setStudio(true);
  }
  const openFile = useRef<HTMLInputElement>(null);
  const workspace = useRef<HTMLDivElement>(null);
  const focusCursor = useRef(false);
  const [page, setPage] = useState(1);
  const clipboard = useRef<{ ids: string[] } | null>(null);
  const desk=useWorkspace(width,account);
  const mobile = desk.mobile;
  const [single, setSingle] = useState(false);
  const [revisit,setRevisit]=useState<ProofView|null>(null);
  const staff = staffOf(p,pos.voiceId);
  const part = partFor(p.score,staff.id);
  const ms = staff.measures;
  const inst = instrumentFor(p,staff.id);
  const partId = single ? part.id : undefined;
  const offset = display.layouts.view === "written" ? inst.writtenOffset : 0;
  const point = locate(p, pos.voiceId, pos.start);
  const voice = point.m.voices.indexOf(point.v);
  const columns = mobile ? width < 540 ? 2 : 3 : second && width < 1130 ? 2 : 4;
  const views = useMemo(() => pageViews(display, partId), [display, partId]);
  const pages = useMemo(() => printing ? views.proof() : views.editor(columns), [views, columns, printing]);
  const printPages = panel === "settings" ? views.proof() : null;
  const measureIndex=ms.indexOf(point.m);
  const blocks=useMemo(()=>exercises(p),[p]);
  const exerciseIndex=blocks.findIndex(g=>g.first<=measureIndex && measureIndex<g.end);
  const exerciseStart=blocks[exerciseIndex]!.first;
  const preceding=ms.slice(exerciseStart,measureIndex+1).reverse();
  const attributes = {
    key:keyFor(preceding.find(m=>m.key)?.key ?? "C",offset),
    clef:preceding.find(m=>m.clef)?.clef ?? (staff.id===part.id?inst.clef??"treble":"bass"),
  };
  function chooseStaff(id: string, at = 0) {
    const other = staffs(p.score).find(s=>s.id===id);
    const bar = other?.measures[at];
    if (!bar) return;
    select({voiceId:(bar.voices[voice] ?? bar.voices[0]!).id,start:[0,1],ids:[]});
  }
  const count = measureIndex + 1;
  const pulse = useMemo(()=>pulseAt(p,count-1),[p,count]);
  const printedNumber = measureNumber(ms,count-1);
  const editing = describePosition(point,inst,printedNumber,pos.start);
  const active = [
    "mode-" + (input.rest ? "rest" : "note"),
    "duration-" + input.unit,
    "dots-" + input.dots,
    "voice-" + (voice + 1),
    "meter-" + point.m.meter.join("/"),
    "key-" + (attributes.key ?? "C"),
    "clef-" + (attributes.clef ?? "treble"),
    "bar-" + (point.m.bar ?? "single"),
    ...(point.e.marks ?? []),
    ...(point.e.kind === "note"
      ? ["head-" + (point.e.head ?? "normal"), "stem-" + (point.e.stem ?? "auto")]
      : []),
    point.e.kind === "note" ? "accidental-" + point.e.accidental : "",
  ];

  function notify(text: string) {
    setToast(text);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setToast(""), 3100);
  }
  const player = usePlayer(p, volume, rehearsal, count - 1, notify, staff.id, partId);
  const { stop, togglePlay, sounding } = player;
  // Evitar a fala contínua de cada ataque durante a execução. Ao pausar,
  // informar o evento ouvido e manter separado o destino da edição.
  const paused=useMemo(()=>player.paused && player.reading ? playbackPosition(p,player.reading) : undefined,
    [p,player.paused,player.reading]);
  const shown=paused??editing;
  const announcement=player.paused ?
    "Reprodução pausada. "+(paused?paused.spoken+" ":"")+"Edição. "+editing.spoken : editing.spoken;
  const delivery=useDelivery(account,notify);
  function open(which: Panel | null) {
    setReturnNotice("");
    if(panel==="export" && !which) setRevisit(null);
    // O sistema que abriu o diálogo pode ser substituído ao girar a tela.
    if (which && document.activeElement?.matches(".staff")) focusCursor.current=true;
    setIssue("");
    if (which !== "import") setSource(null);
    if (which!=="span") setSpan(null);
    setPanel(which);
  }
  function detachGuest(project: Project) {
    const id = uid();
    const fork = (source: Project) => ({
      ...source, score: { ...source.score, id, title: copyTitle(source.score.title) },
    });
    // O primeiro comando depois do conflito pode ser o próprio desfazer.
    // Remapear também o refazer, sem copiar as partes nem perder o cursor.
    const remap = (snapshot: Snapshot) => ({ ...snapshot, p: fork(snapshot.p) });
    const copy = fork(project);
    past.current = past.current.map(remap);
    future.current = future.current.map(remap);
    setState(prev => prev.p.score.id === project.score.id ? { ...prev, p: copy } : prev);
    dirtyGuest.current = true;
    setSaved(false);
    return copy;
  }
  function pendingCopy() {
    detachGuest(p);
    notify("Alteração em outra aba. Esta edição virou uma cópia. Salve para mantê-la.");
  }
  function checkGuest() {
    if (account || !saved) return false;
    try { assertLocalRevision(p); }
    catch (error) {
      if (error instanceof LocalConflictError) {
        pendingCopy();
        return true;
      }
      // A indisponibilidade do armazenamento não deve impedir o resgate por download.
    }
    return false;
  }
  function persist(project: Project, manual = false, previous = p) {
    if (account) {
      void account.sync
        .edit(project, manual)
        .then(async () => {
          if (!manual) return;
          await account.sync.flush();
          void account.auto?.flush();
          const current = account.sync.snapshot();
          notify(
            current.error ||
              (current.pending ? "Alterações pendentes." : "Salvo na conta · revisão " + current.base),
          );
        })
        .catch(fail);
      return;
    }
    let separated = false;
    try {
      try {
        save(project, previous);
      } catch (error) {
        if (!(error instanceof LocalConflictError)) throw error;
        // O evento de outra aba pode não ter chegado antes da gravação.
        separated = true;
        save(detachGuest(project));
      }
      dirtyGuest.current = false;
      setSaved(true);
      if (separated) notify("Alteração em outra aba. Sua edição foi salva como cópia.");
      else if (manual) notify("Salvo neste navegador.");
    } catch {
      dirtyGuest.current = true;
      setSaved(false);
      notify(separated ? "Cópia pendente. Baixe a edição em memória na biblioteca."
        : "Sem espaço local. Exporte uma cópia .solano.");
    }
  }
  function savePending() {
    if (account || !dirtyGuest.current) return;
    persist(p, true);
    if (dirtyGuest.current) throw new Error("Não foi possível salvar. Libere espaço ou baixe a edição em memória na biblioteca.");
    setIssue("");
  }
  function load(project: Project, attached = false) {
    // A janela pode estar aberta desde antes do conflito entre abas.
    if (!account && (dirtyGuest.current || (!attached && checkGuest()))) {
      setIssue("Salve a edição pendente antes de trocar de partitura.");
      return false;
    }
    setRecent([]);
    if (!attached) {
      try {
        account?.sync.assertSwitchable();
      } catch (e) {
        fail(e);
        return false;
      }
    }
    if (panel === "import" && !attached) {
      const base = account?.sync.confirmedRevision(p.score.id);
      if (account && base) {
        // A importação já abre outra obra. Uma falha na anotação do
        // histórico não pode impedir a leitura do arquivo local.
        void account.api.beforeImport(p.score.id, base).catch(() =>
          notify("Não foi possível marcar a revisão anterior na conta. Ela permanece na biblioteca."));
      } else if (!account && saved) {
        try { saveCheckpoint(p, "import"); }
        catch { notify("Sem marco antes da importação. Confira o original na biblioteca."); }
      }
    }
    stop();
    past.current = [];
    future.current = [];
    clipboard.current = null;
    setSingle(false);
    setRevisit(null);
    setReadView(null);
    setRehearsal(defaultRehearsal);
    setInput(defaults);
    mode("write");
    const first=cursorAt(project);
    readingAt.current=first;
    setState({p:project,pos:first});
    open(null);
    setZoom(100);
    workspace.current?.scrollTo(0, 0);
    setPage(1);
    if (!attached) persist(project, false, project);
    else if (!account) setSaved(library().some(item => item.id === project.score.id));
    return true;
  }
  function change(fn: (project: Project) => Position | void) {
    const copy = structuredClone(p);
    const next = fn(copy) ?? pos;
    copy.score.revision++;
    for (const line of staffs(copy.score)) {
      const instrument=instrumentFor(copy,line.id);
      if (!instrument.strings && !instrument.kit) continue;
      for (const m of line.measures) for (const v of m.voices) for (const event of v.events) {
        if (event.kind!=="note") continue;
        if (instrument.strings) fitTab(instrument,event);
        if (event.hit) {
          const hit=instrument.kit?.find(h=>h.id===event.hit);
          if (!hit || hit.midi!==event.midi || hit.head!==(event.head??"normal"))
            throw new Error("Escolha o golpe e a cabeça no mapa de percussão.");
        }
      }
    }
    copy.layouts=checkPositions(copy.score,copy.layouts,true);
    if (panel && panel !== "pitch" && panel !== "midi") parseProject(copy);
    else validate(copy);
    if (checkTies(copy) && !checkTies(p))
      throw new Error("Remova a ligadura antes de alterar a nota ligada.");
    remember({p:copy,pos:next});
  }
  function remember({p:copy,pos:next}:Snapshot) {
    if (!account && saved && structureChanged(p, copy)) {
      try { saveCheckpoint(p, "structure"); }
      catch { notify("Sem marco antes de alterar a estrutura. Baixe uma cópia da edição."); }
    }
    if (entryMode==="range") mode("select");
    extension.current=null;
    stop();
    past.current = [...past.current.slice(-79), state];
    future.current = [];
    setState({ p: copy, pos: next });
    persist(copy);
    const result=locate(copy,next.voiceId,next.start).e;
    if (result.kind==="note") {
      const current=instrumentFor(copy,staffOf(copy,next.voiceId).id);
      if (current.strings && (!result.tab || result.extraTabs?.includes(null))) notify("Sem posição na TAB. Confira a afinação e a altura.");
      else if (!current.percussion && checkRange(current,result.midi)!=="inside") notify("Nota fora da extensão de referência. Confira a parte.");
    }
  }
  function step(redo = false) {
    const [from, to] = redo ? [future, past] : [past, future];
    const next = from.current.pop();
    if (!next) return;
    stop();
    to.current.push(state);
    setState(next);
    persist(next.p);
  }
  function select(position: Position) {
    extension.current=null;
    if (entryMode==="range") mode("select");
    setState({ p, pos: position });
  }
  function extendTo(tip:Position,from?:Position) {
    const previous=extension.current;
    const anchor=from??(previous?.tip===pos?previous.anchor:pos);
    const next=selectRange(p,anchor,tip);
    setFirstTouch(null);
    setEntryMode("select");
    extension.current={anchor,tip:next};
    setState({p,pos:next});
  }
  function fail(e: unknown) {
    if (panel) setIssue(message(e));
    else notify(message(e));
  }
  function reviewDuration(dest:Position,next:Input,midi:number,resize=false,fromMidi=false) {
    const {v,m,e}=locate(p,dest.voiceId,dest.start);
    if (e.tuplet || (e.kind==="note" && !resize && !fromMidi)) return false;
    const at=resize?e.start:dest.start;
    const len=duration(next);
    const end=sum([at,len]);
    const overflow=compare(end,m.pickup??m.meter)>0;
    const occupied=v.events.some(item=>item.kind==="note" && (!resize || item!==e) &&
      compare(item.start,end)<0 && compare(sum([item.start,item.duration]),at)>0);
    if(!overflow && !occupied)return false;
    if(inst.kit && fromMidi)throw new Error("Para este golpe, selecione uma pausa que comporte a figura na mesma barra.");
    const plan=previewSpan(p,dest.voiceId,at,len,resize);
    const pitch=resize?(e.kind==="note"?e.midi:null):next.rest?null:midi;
    setSpan({plan,midi:pitch,fromMidi});
    setIssue("");
    if(!fromMidi)open("span");
    return true;
  }
  function writeGesture(dest:Position,next:Input,midi:number) {
    if(reviewDuration(dest,next,midi))return false;
    remember(writePosition(p,dest,next,midi));
    return true;
  }
  function applySpan(replace:boolean) {
    if(!span)return;
    try {
      const {plan,midi,fromMidi}=span;
      const {project,ids}=writeSpan(p,plan,midi,replace);
      let cursor=selectedPosition(project,ids[0]!);
      if(fromMidi){
        const last=plan.fragments.at(-1)!;
        const bars=staffs(project.score).find(s=>s.id===plan.staffId)!.measures;
        const bar=bars[last.index]!;
        const stop=sum([last.start,last.duration]);
        const inside=compare(stop,bar.pickup??bar.meter)<0;
        const v=(inside?bar:bars[last.index+1])?.voices[plan.ordinal];
        if(v)cursor={voiceId:v.id,start:inside?stop:[0,1],ids:[]};
      }
      remember({p:project,pos:cursor});
      setSpan(null);
      if(!fromMidi)open(null);
    } catch(error){fail(error);}
  }
  function revealProof(item:ProofIssue,view:ProofView) {
    const line=staffs(p.score).find(s=>s.id===item.staffId);
    const target=line?.measures.find(m=>m.id===item.measureId);
    if(!target?.voices.some(v=>v.id===item.voiceId)) {
      notify("O compasso mudou. Reabra a prova.");
      return;
    }
    setSingle(Boolean(view.part));
    select({voiceId:item.voiceId,start:item.start,ids:[]});
    const targetPanel=item.title==="heading" ? "heading" :
      item.title==="exercise" ? "renameExercise" : item.title==="score" ? "rename" : null;
    open(targetPanel);
    setRevisit(view);
    if (!targetPanel) focusCursor.current=true;
  }
  function jump(staffId:string,index:number,voice:number,start:Fraction,focus=false) {
    const active=staffs(p.score).find(s=>s.id===staffId);
    const bar=active?.measures[index];
    if(!bar) throw new Error("Compasso indisponível.");
    const voiceId=bar.voices[voice]?.id;
    if(voiceId)select({voiceId,start,ids:[]});
    else change(d=>{
      ensureVoice(d,staffId,voice+1);
      const current=staffs(d.score).find(s=>s.id===staffId)!.measures[index]!;
      return {voiceId:current.voices[voice]!.id,start,ids:[]};
    });
    if (focus) {
      focusCursor.current=true;
      return;
    }
    requestAnimationFrame(()=>{
      const target=workspace.current?.querySelector<SVGGElement>(`[data-measure-id="${CSS.escape(bar.id)}"]`);
      target?.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"});
    });
  }
  function choose(cmd: Command, dest = pos, dropMidi?: number) {
    try {
      const { kind, value } = cmd;
      const { e, m } = locate(p, dest.voiceId, dest.start);
      setRecent(list => [cmd.id, ...list.filter(id => id !== cmd.id)].slice(0, 6));
      if (kind === "voice") {
        const line=staffOf(p,dest.voiceId);
        jump(line.id,line.measures.indexOf(m),Number(value)-1,dest.start);
        return;
      }
      if (kind === "mode" || kind === "duration" || kind === "dots") {
        const next = { ...input };
        if (kind === "mode") next.rest = value === "rest";
        if (kind === "duration") next.unit = Number(value);
        if (kind === "dots") next.dots = input.dots === Number(value) ? 0 : Number(value);
        mode("write");
        setInput(next);
        if (dropMidi !== undefined && (kind === "mode" || e.kind === "rest")) {
          writeGesture(dest,next,dropMidi);
        } else if (kind !== "mode" && dest.ids.length && !reviewDuration(dest,next,0,true))
          change((d) => edit(d, dest, cmd, offset, next));
        return;
      }
      if (kind === "text" || value === "pickup" || value === "transpose" || value === "measures" || value === "tuplet" || value === "region") {
        select(dest);
        open(value as Panel);
        return;
      }
      change((d) => edit(d, dest, cmd, offset, input));
    } catch (e) {
      fail(e);
    }
  }

  const pick: StaffProps["onPick"] = (voiceId, start, midi, eventId, extend, dropId, multiple, keyboard) => {
    const dest = { voiceId, start, ids: [eventId] };
    if (dropId) {
      const cmd = byId.get(dropId);
      if (cmd) choose(cmd, pos.ids.includes(eventId) && pos.ids.length > 1 ? pos : dest, midi);
      return;
    }
    // Tab muda a pauta em foco sem alterar a seleção. Ler uma pausa com
    // Tab ou as setas não arma a escrita. N permite gravar no ponto atual.
    if (keyboard && !extend && player.paused) {
      open("events");
      return;
    }
    const otherEvent=voiceId!==pos.voiceId || eventId!==point.e.id;
    if (keyboard && !extend && entryMode!=="range" &&
        (otherEvent || readingAt.current===pos || (entryMode==="select" && pos.ids.includes(eventId)))) {
      if (otherEvent) select(dest);
      open("events");
      return;
    }
    if (extend) { extendTo(dest); return; }
    if (multiple) {
      const ids = pos.ids.includes(eventId) ? pos.ids.filter((id) => id !== eventId) : [...pos.ids, eventId];
      select({ ...dest, ids });
      return;
    }
    try {
      if (entryMode==="range") {
        if (firstTouch) extendTo(dest,firstTouch);
        else {setFirstTouch(dest);setState({p,pos:dest});}
        return;
      }
      const { e } = locate(p, voiceId, start);
      if (entryMode==="write" && (e.kind === "rest" || input.rest)) writeGesture(dest,input,midi);
      else select(dest);
    } catch (e) {
      notify(message(e));
      select(dest);
    }
  };

  function searchTools() {
    showPalette(true);
    setSearch((n) => n + 1);
  }
  function move(direction: number, extend=false) {
    const events = notesOf(p, voice, pos.voiceId),
      index = events.findIndex((e) => e.id === point.e.id);
    const next = events[index + direction];
    if (next) {
      const dest=selectedPosition(p,next.id);
      if (extend) extendTo(dest);
      else select(dest);
      focusCursor.current=true;
    }
  }
  // A pauta de destino pode estar em outro sistema ou numa página que
  // só foi montada ao receber a seleção. Esperar o desenho e a saída do
  // diálogo antes de devolver o teclado ao ponto de leitura.
  useLayoutEffect(()=>{
    if (!focusCursor.current || panel || printing) return;
    readingAt.current=pos;
    let disposed=false;
    const origin=document.activeElement;
    const restore=()=>{
      if (disposed) return;
      focusCursor.current=false;
      if (document.activeElement!==origin && document.activeElement!==document.body) return;
      const line=workspace.current?.querySelector(".staff-selection line");
      line?.closest<HTMLElement>(".staff")?.focus({preventScroll:true});
      line?.scrollIntoView({block:"nearest",inline:"nearest",behavior:"instant"});
    };
    if (document.fonts.status==="loaded") restore();
    else void document.fonts.ready.then(restore);
    return ()=>{disposed=true;};
  },[pos,panel,printing,palette,second,width]);
  useEffect(() => {
    const beginPrint = () => flushSync(() => setPrinting(true));
    const endPrint = () => setPrinting(false);
    window.addEventListener("beforeprint", beginPrint);
    window.addEventListener("afterprint", endPrint);
    const size = () => {
      const active=document.activeElement;
      if (innerWidth!==width && active?.matches(".staff") && active.querySelector(".staff-selection line"))
        focusCursor.current=true;
      const other=active?.closest<HTMLElement>('[data-palette="secondary"]');
      if (innerWidth<=920 && other && !other.hidden) {
        const tab=other.dataset.tab ?? "Notas";
        const term=other.querySelector<HTMLInputElement>('input[type="search"]')?.value;
        showPalette(true);
        const focus = active?.closest(".pa-grip, .pa-position, .pa-pin") ? "position" : "tab";
        requestTab(old=>({tab,seq:old.seq+1,focus,...(term!==undefined?{term}:{})}));
      }
      setWidth(window.innerWidth);
    };
    window.addEventListener("resize", size);
    return () => {
      window.removeEventListener("resize", size);
      window.removeEventListener("beforeprint", beginPrint);
      window.removeEventListener("afterprint", endPrint);
    };
  }, [width]);
  useLayoutEffect(() => {
    const space=workspace.current;
    if(printing || !space) return;
    let disposed=false, frame=0;
    const reveal=()=>{
      if (disposed) return;
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>{
        const active=document.activeElement;
        if (active && space.contains(active) && active!==space && !active.closest(".staff")) return;
        const selected=space.querySelector(".staff-selection line");
        if (!selected) return;
        const area=space.getBoundingClientRect();
        const cursor=selected.getBoundingClientRect();
        if(cursor.top-12<area.top || cursor.bottom+12>area.bottom ||
          cursor.left<area.left || cursor.right>area.right)
          selected.scrollIntoView({block:mobile?"nearest":"center",inline:"nearest",behavior:"instant"});
      });
    };
    // No primeiro desenho a pauta aguarda as fontes. Girar ou ampliar também
    // pode mudar somente a altura disponível, sem alterar a largura da janela.
    void document.fonts.ready.then(reveal);
    const observer=new ResizeObserver(reveal);
    observer.observe(space);
    return ()=>{disposed=true;observer.disconnect();cancelAnimationFrame(frame);};
  },[mobile,desk.shortTray,desk.above,palette,printing,width,zoom,p.score.id]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (
        panel || document.querySelector("dialog.studio-window[open]") ||
        e.defaultPrevented || e.isComposing ||
        e.target instanceof HTMLElement && e.target.isContentEditable ||
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      )
        return;
      const mod = e.ctrlKey || e.metaKey,
        k = e.key.toLowerCase();
      if (e.altKey) {
        const index = Number(e.code.replace("Digit", "")) - 1;
        if (!mod && categories[index]) {
          e.preventDefault();
          showPalette(true);
          setSearch(0);
          requestTab((prev) => ({ tab: categories[index]!, seq: prev.seq + 1, focus:"tab" }));
        }
        return;
      }
      try {
        const id=resolveKey(keyConfig,e);
        const base=id && originalKey(id);
        if (id==="help") {
          e.preventDefault();
          open("help");
          return;
        }
        // A figura escolhida pelo teclado afeta a próxima nota. Um clique na
        // paleta também pode redimensionar a seleção. Conservar essa diferença.
        if (id && !base) {
          const action=byId.get(id);
          if (action) {
            e.preventDefault();
            choose(action);
          }
          return;
        }
        const command=base ? writingKey({
          key:base.replace(/^Shift\+/,""),shiftKey:base.startsWith("Shift+"),
          ctrlKey:false,metaKey:false,altKey:false,repeat:false,isComposing:false,
        },input) : k==="escape"?writingKey(e,input):undefined;
        if (command?.kind==="pitch") {
          if (command.chord) change(d=>addWrittenPitch(d,pos,command.letter,offset));
          else {
            setByDegree(false);
            setPitch(suggestedPitch(p,pos,command.letter,offset));
            open("pitch");
          }
        } else if (command?.kind==="figure") {
          mode("write");
          setInput(command.input);
        } else if (command?.kind==="write") mode("write");
        else if (command?.kind==="select") {
          mode("select"); select({...pos,ids:[]});setSecond(false);
        }
        else if (mod && k==="g") open("position");
        else if (mod && k === "k") searchTools();
        else if (mod && k === "z") step(e.shiftKey);
        else if (mod && k === "y") step(true);
        else if (mod && k === "s") persist(p, true);
        else if (mod && k === "c" && pos.ids.length) {
          clipboard.current = { ids: pos.ids };
          notify("Seleção copiada.");
        } else if (mod && k === "v" && clipboard.current) {
          const revised = pasteRegion(p, clipboard.current.ids, pos);
          const event = locate(revised, pos.voiceId, pos.start).e;
          remember({ p:revised, pos:{...pos, ids:[event.id]} });
        } else if (mod) return;
        else if (k === "delete" || k === "backspace") choose(byId.get("action-erase")!);
        else if (k === " " && !(e.target instanceof HTMLButtonElement)) togglePlay();
        else if (k === "arrowleft" || k === "arrowright") move(k === "arrowleft" ? -1 : 1, e.shiftKey);
        else if (k === "arrowup" || k === "arrowdown") {
          const delta = k === "arrowup" ? 1 : -1;
          if (entryMode === "write" && !inst.percussion && (point.e.kind === "rest" || !pos.ids.length)) {
            e.preventDefault();
            const from = previewAnchor(p,pos,offset);
            const next = e.shiftKey ? from + 12*delta : degree(from,attributes.key,delta);
            if (next < Math.max(0,offset) || next > Math.min(127,127+offset))
              throw new Error("Altura fora da extensão MIDI.");
            setByDegree(true);
            setPitch(next);
            open("pitch");
            return;
          }
          if (!pos.ids.length || !allEvents(p).some(ev=>ev.kind==="note" && pos.ids.includes(ev.id))) return;
          change((d) => {
            for (const ev of allEvents(d))
              if (ev.kind === "note" && pos.ids.includes(ev.id)) {
                const n = ev.midi + (k === "arrowup" ? 1 : -1) * (e.shiftKey ? 12 : 1);
                if (n < 0 || n > 127) throw new Error("Altura fora da extensão MIDI.");
                ev.midi = n;
                delete ev.accidental;
              }
          });
        } else return;
        e.preventDefault();
      } catch (err) {
        e.preventDefault();
        fail(err);
      }
    };
    document.addEventListener("keydown", key);
    return () => document.removeEventListener("keydown", key);
  });
  useEffect(() => {
    if (account) return;
    function conflict(ev: StorageEvent) {
      if (localConflict(p.score.id, ev)) pendingCopy();
    }
    window.addEventListener("storage", conflict);
    return () => window.removeEventListener("storage", conflict);
  }, [p, account]);
  useEffect(() => {
    const beforeLeave = (e: BeforeUnloadEvent) => {
      const status = account?.sync.snapshot();
      if (
        dirtyGuest.current ||
        interrupted ||
        (status?.pending && (!account?.trusted || !status.localTime || status.localError))
      ) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    if (account) window.addEventListener("online", account.sync.flush);
    window.addEventListener("beforeunload", beforeLeave);
    return () => {
      clearTimeout(timer.current);
      if (account) window.removeEventListener("online", account.sync.flush);
      window.removeEventListener("beforeunload", beforeLeave);
    };
  }, [account, interrupted]);

  function importScore(file: File) {
    stop();
    setSource(file);
    // A biblioteca sai da tela. Ao fechar a revisão, focar a seleção
    // da cópia aberta ou da obra original em caso de cancelamento.
    focusCursor.current = true;
    open("import");
  }
  function submit(data: FormData) {
    const get = (field: string) => String(data.get(field) ?? "").trim();
    const value = get("value");
    try {
      if (panel === "create") {
        const models=get("instrument").startsWith("personal:")?readModels(modelKey(account)):[];
        if (!load(createFromPreset(data,models))) return;
        showPalette(true);
        setSearch(0);
        requestTab((prev) => ({ tab: "Notas", seq: prev.seq + 1 }));
        return;
      }
      if(panel==="position"){
        const spot=readPosition(ms,data);
        if (player.paused) stop();
        jump(staff.id,spot.index,spot.voice,spot.start,true);
        open(null);
        return;
      }
      if (panel==="settings" || panel==="import" || panel==="export") return;
      if (panel==="midi" || panel==="measures" || panel==="span" || panel==="region" || panel==="polyphony" || panel==="events" || panel==="assignments") return;
      if (panel === "mixer") {
        setRehearsal(readRehearsal(p,data));
        setVolume(Number(value) / 100);
        stop();
        open(null);
        return;
      }
      if (panel === "pitch") {
        if (writeGesture(pos,{...input,rest:false},pitch-offset))open(null);
        return;
      }
      if (panel === "transpose") {
        const result=transposeForm(p,part.id,data);
        const reviews=staffs(result.score).flatMap(s=>s.measures).flatMap(m=>m.voices)
          .flatMap(v=>v.events).filter(e=>e.kind==="note" && e.chordReview);
        remember({p:result,pos});
        if (reviews.length) notify(reviews.length===1?"Uma cifra ou digitação requer revisão.":
          reviews.length+" cifras ou digitações requerem revisão.");
        open(null);
        return;
      }
      change((d) => {
        const { m, v, e } = locate(d, pos.voiceId, pos.start);
        switch (panel) {
          case "tuplet": {
            const ids=setTuplet(v,pos.start,{
              actual:Number(get("actual")), normal:Number(get("normal")), unit:Number(get("unit")),
            });
            return {...pos,ids:[ids[0]!]};
          }
          case "addPitch":
            if (e.kind !== "note") throw new Error("Escolha uma nota.");
            if (pitch - offset < 0 || pitch - offset > 127 || pitch - offset === e.midi)
              throw new Error("Escolha outra altura.");
            toggleChordPitch(e, pitch - offset);
            break;
          case "heading":
            applyOverride(d,partId,{heading:value});
            break;
          case "renameExercise":
            renameExercise(d,exerciseIndex,value);
            break;
          case "rename":
            d.score.title = value || "Sem título";
            break;
          case "tempo":
            applyPulse(d,pos,count-1,data);
            break;
          case "rehearsal":
            m.rehearsal = value;
            break;
          case "text":
            e.text = value;
            break;
          case "chord":
            if (e.kind !== "note") throw new Error("Escolha uma nota para a cifra.");
            applyChord(e,inst,data);
            if(e.chordReview)notify("Cifra mantida com indicação de revisão.");
            break;
          case "lyric":
            if (e.kind !== "note") throw new Error("Escolha uma nota para a letra.");
            d.score = applyLyrics(d.score,v.id,e.id,data,d.layouts.breaks);
            break;
          case "pickup": {
            const first = d.score.parts[0]!.measures[0]!;
            const len: Fraction = [1, Number(value)];
            if (first.pickup) d.score = setPickup(d.score, value ? len : null);
            else {
              d.score = addPickup(d.score, len);
              d.layouts.breaks = [
                d.score.parts[0]!.measures[0]!.id,
                ...d.layouts.breaks.filter((id) => id !== first.id),
              ];
            }
            return startAt(d);
          }
          case "instruments": {
            const next=updatePlayers(d,part.id,data,account);
            if (!staffs(d.score).some(s=>s.id===staff.id) || next.id!==part.id) {
              return {voiceId:next.measures[count-1]!.voices[0]!.id,start:[0,1],ids:[]};
            }
            break;
          }
          case "tuning": updateCourses(d,pos,part.id,data); break;
          case "hit": return submitPercussion(d,part.id,pos,input,data);
        }
      });
      open(null);
    } catch (e) {
      fail(e);
    }
  }

  function promptPitch() {
    if (point.e.kind !== "note") {
      notify("Escolha uma nota para formar um acorde.");
      return;
    }
    setByDegree(false);
    setPitch(Math.max(0,offset,Math.min(127,127+offset,point.e.midi + offset + 4)));
    open("addPitch");
  }
  const twoHands=canCrossStaff(p,staff.id);
  const simpleText = panel === "heading" || panel === "text" || panel === "rename" || panel === "renameExercise" || panel === "rehearsal";
  const sheetButtons = [
    { label: "Instrumentos", icon: <Guitar />, run: () => open("instruments") },
    { label: "Mixagem", icon: <SlidersVertical />, run: () => open("mixer") },
    { label: "Página", icon: <FileText />, run: () => open("settings") },
  ];
  const controls = (
    <>
      <Tool name="Desfazer" click={() => step()} disabled={!past.current.length}>
        <Undo2 />
      </Tool>
      <Tool name="Refazer" click={() => step(true)} disabled={!future.current.length}>
        <Redo2 />
      </Tool>
      <span className="rule" />
      <Tool
        name="Voltar ao início"
        click={() => {
          if (player.active) return player.rewind();
          stop();
          select(startAt(p));
          workspace.current?.scrollTo(0, 0);
        }}
      >
        <SkipBack size={19} fill="currentColor" />
      </Tool>
      <Transport player={player}/>
      {!player.active && <Tool name={withVisible("Andamento", pulse.bpm+" bpm")} click={() => open("tempo")} cls="bpm">
        <Music2 size={18} />
        {pulse.bpm} bpm
      </Tool>}
    </>
  );
  // O texto visível destes botões muda com a obra e também entra no nome acessível.
  const exportText = delivery.status?.busy ? "Gerando…" : revisit ? "Voltar à prova" : "Exportar";
  const driveStatus = auto?.enabled ? driveLabel(auto,p.score.id,!!sync?.pending) : "";
  const accountText = sync?.error ? "Revisar" : sync?.pending ? "Pendente" : sync?.base ? "Rev. " + sync.base : "Conta";
  const pageText = continuous ? "Leitura contínua" : "Página "+Math.min(page,pages.length)+" de "+pages.length;
  const placeText = ["Compasso "+shown.number,"Tempo "+shown.beat,shown.voice,
    !paused && pos.ids.length > 1 && pos.ids.length+" itens"].filter(Boolean).join(", ");
  const searchKey = (/Mac|iP(ad|hone)/.test(navigator.platform) ? "⌘" : "Ctrl") + " K";
  const onScroll = () => {
    const area = workspace.current!;
    const rects = [...area.querySelectorAll("article")];
    const edge = area.getBoundingClientRect().top + area.clientHeight * 0.5;
    setPage(Math.max(1, rects.filter((x) => x.getBoundingClientRect().top < edge).length));
  };
  return (
    <div
      className={"editor" + (palette ? " tray-open" : "") + (desk.shortTray ? " short-tray" : "") + (desk.above ? " top-tray" : "")}
      style={{ "--zoom": zoom / 100 } as CSSProperties}
    >
      <header className="topbar">
        <div className="brand-zone">
          <Tool name="Minhas partituras, SolanoMusic" click={() => shelf()} cls="brand">
            <Logo />
            <span>SolanoMusic</span>
          </Tool>
          <span className="rule" />
          <Tool name={withVisible("Renomear partitura", p.score.title)} cls="filename" click={() => open("rename")}>
            <span>{p.score.title}</span>
            <ChevronDown size={16} />
          </Tool>
          <Tool
            name={sync ? "Salvar na biblioteca" : saved ? "Salvo neste navegador" : "Salvar agora"}
            cls="save-state"
            click={() => persist(p, true)}
          >
            {saved ? <MonitorCheck size={21} /> : <Save size={21} />}
          </Tool>
        </div>
        <div className="toolbar">{controls}</div>
        <div className="top-actions">
          <Tool name="Nova partitura" cls="new" click={() => open("create")}>
            <FilePlus2 size={21} />
          </Tool>
          <Tool name="Salvar" cls="outline save" click={() => persist(p, true)}>
            <Save size={18} />
            Salvar
          </Tool>
          <Tool name={withVisible(revisit?"Voltar à prova":"Exportar", exportText)} cls="primary export" click={() => open("export")}>
            <Download size={18} /> {exportText} <ChevronDown size={15} />
          </Tool>
          <Tool
            name={withVisible("Conta e sincronização", accountText) + (driveStatus ? " · "+driveStatus : "")}
            cls={"cloud-trigger" + (sync?.error ? " attention" : sync?.pending ? " pending" : "")}
            click={() => shelf(driveStatus ? "Drive" : "Conta")}
          >
            <Cloud size={21} />
            <span aria-live="polite">
              {accountText}{driveStatus && <small className="auto-hint">{driveStatus}</small>}
            </span>
          </Tool>
        </div>
      </header>
      <main className="workspace" ref={workspace} onScroll={onScroll} aria-label="Partitura">
        <div className="paper-area" data-reading={continuous && !printing ? "continuous" : "pages"}>
          {!printing && <EntryTools mode={entryMode} input={input} started={!!firstTouch} size={pos.ids.length} setMode={mode} writeKey={visibleKey(keyConfig,"mode-note")} onRead={()=>open("events")}/>}
          {(p.score.parts.length>1 || inst.writtenOffset!==0 || inst.strings || inst.percussion || twoHands) && !printing && <div className="score-strip" role="group" aria-label="Grade e partes">
            {p.score.parts.length>1 && <select aria-label="Vista da partitura" value={partId ?? ""} onChange={e=>{
              const id = e.target.value;
              setSingle(Boolean(id));
              if (id) chooseStaff(id,count-1);
              workspace.current?.scrollTo(0,0);
            }}>
              <option value="">Grade geral</option>
              {p.score.parts.map((item,i)=><option key={item.id} value={item.id}>
                {i+1}. {instrumentFor(p,item.id).name}
              </option>)}
            </select>}
            <button type="button" aria-pressed={display.layouts.view==="concert"}
              onClick={()=>setReadView(display.layouts.view==="concert"?"written":"concert")}>
              {display.layouts.view==="concert" ? "Som real" : "Altura escrita"}
            </button>
            {twoHands && point.e.kind==="note" && <button type="button" onClick={()=>{
              const event=point.e;
              if(event.kind!=="note") return;
              try { change(d=>setCrossStaff(d,event.id,!event.crossStaff)); }
              catch(err) { notify(message(err)); }
            }}>{point.e.crossStaff?"Mostrar na pauta original":"Mostrar na outra pauta"}</button>}
            {inst.strings && <button onClick={()=>open("tuning")}>Afinação e TAB</button>}
            {inst.percussion && <button onClick={()=>open("hit")}>Mapa de percussão</button>}
            <button type="button" aria-label="Editar formação, Instrumento" onClick={()=>open("instruments")}><Plus size={16}/><span className="mode-text">Instrumento</span></button>
          </div>}
          <ScoreSheet project={display} pages={pages} partId={partId} active={staff}
            printing={printing} voice={voice} onPick={pick} onStaff={chooseStaff}
            onMoveNote={entryMode==="write" && !player.active && !panel && !inst.percussion ?
              (id,midi)=>{
                if(point.e.id!==id || pos.ids[0]!==id || point.e.kind!=="note") return;
                try {writeGesture(pos,{...input,rest:false},midi);} catch(error) {fail(error);}
              } : undefined}
            selected={printing ? [] : sounding ? [sounding] : pos.ids}
            cursor={printing ? null : player.cursor ?? pos}
            onTitle={()=>open("rename")} onInstrument={()=>open("instruments")}/>
        </div>
      </main>
      <nav className="rail" aria-label="Ferramentas do projeto">
        <Tool
          name="Escrita"
          cls={"mobile-tray-toggle" + (palette ? " picked" : "")}
          click={() => {
            setSearch(0);
            showPalette(!palette);
          }}
        >
          <PenLine />
          Escrita
        </Tool>
        {sheetButtons.map(({ label, icon, run }) => (
          <Tool key={label} name={label} click={run}>
            {icon}
            {label}
          </Tool>
        ))}
        <div className="extra-tools">
          <Tool name="Studio 2 · Transcrever MP3" click={openStudio}>
            <Music2/> Studio MP3
          </Tool>
          <Tool name="Entrada MIDI" click={()=>open("midi")}>
            <Keyboard/> MIDI
          </Tool>
          <Tool name="Abrir biblioteca" click={() => shelf()}>
            <Library />
            Biblioteca
          </Tool>
          <Tool name="Formar acorde" click={promptPitch}>
            <KeyboardMusic />
            Acorde
          </Tool>
          <Tool name={"Buscar " + searchKey + ", comandos e símbolos"} click={searchTools}>
            <Search />
            Buscar <kbd>{searchKey}</kbd>
          </Tool>
          <Tool name="Ajuda e atalhos" click={() => open("help")}>
            <CircleHelp />
            Atalhos
          </Tool>
        </div>
      </nav>
      {palette && (
        <Palette
          desk={desk}
          active={active}
          keys={keyConfig}
          recent={recent}
          onClearRecent={() => setRecent([])}
          onCommand={(cmd) => choose(cmd)}
          onClose={() => {
            focusCursor.current=true;
            setSearch(0);
            showPalette(false);
          }}
          searchRequest={search}
          tabRequest={requestedTab}
        />
      )}
      {second && (
        <Palette
          desk={desk}
          secondary
          active={active}
          keys={keyConfig}
          recent={recent}
          onClearRecent={() => setRecent([])}
          onCommand={(cmd) => choose(cmd)}
          onClose={() => {
            setSecond(false);
            workspace.current?.parentElement?.querySelector<HTMLButtonElement>(".more-palette")?.focus();
          }}
          searchRequest={0}
        />
      )}
      <Tool
        cls="more-palette outline"
        name={!palette ? "Mostrar escrita" : second ? "Fechar paleta adicional" : "Abrir outra paleta"}
        click={() => {
          if (!palette) showPalette(true);
          else setSecond(!second);
        }}
      >
        {palette && second ? <X size={18} /> : <Plus size={18} />}
        {!palette ? "Escrita" : second ? "Fechar paleta" : "Outra paleta"}
      </Tool>
      <footer className="statusbar">
        <Tool name={withVisible("Organizar página", pageText)} cls="page-badge" click={() => open("settings")}>
          {pageText}
        </Tool>
        <span id="score-position" className="sr-only" role="status" aria-live="polite" aria-atomic="true">
          {announcement}
        </span>
        <button type="button" className="position" aria-label={"Ir para compasso e tempo, "+placeText} aria-describedby="score-position"
          title={(player.paused||point.v.name?announcement+" ":"")+"Ir para compasso e tempo · Ctrl+G"}
          aria-keyshortcuts="Control+g Meta+g" onClick={()=>open("position")}>
          <span>{player.paused && <Pause size={12} fill="currentColor" aria-hidden="true"/>}Compasso {shown.number}</span>{" "}
          <span>Tempo {shown.beat}</span>{" "}
          <span className="position-voice">{shown.voice}</span>{" "}
          {!paused && pos.ids.length > 1 && <span>{pos.ids.length} itens</span>}
        </button>
        <div className="zoom">
          <Tool name="Diminuir zoom" click={() => setZoom((z) => Math.max(60, z - 10))}>
            <Minus size={18} />
          </Tool>
          <Tool name={withVisible("Restaurar zoom", zoom+"%")} click={() => setZoom(100)}>
            {zoom}%
          </Tool>
          <Tool name="Aumentar zoom" click={() => setZoom((z) => Math.min(200, z + 10))}>
            <Plus size={18} />
          </Tool>
        </div>
      </footer>
      {studio && <Studio close={()=>setStudio(false)} receive={file=>{
        setStudio(false);
        importScore(file);
      }}/>}
      <input
        ref={openFile}
        type="file"
        hidden
        accept=".solano,.xml,.musicxml,.mxl,.mid,.midi,.enc,.musx,.mus,.sib,.dorico"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) void importScore(file);
          e.target.value = "";
        }}
      />
      {toast && (
        <div className="notice" role="status">
          {toast}
        </div>
      )}
      {panel && (
        <Modal
          key={panel}
          title={titles[panel]}
          close={() => {
            if (!locked.current) open(null);
          }}
          submit={submit}
          onEdit={()=>setIssue("")}
        >
          {panel === "import" && source && (!account && dirtyGuest.current
            ? <p role="status">Salve a edição pendente antes de abrir o arquivo.</p>
            : <ImportPanel file={source} onAccept={load} onCancel={()=>open(null)}/>)}
          {panel === "library" && (
            <LibraryView
              start={libraryPage}
              initialError={returnNotice}
              account={account}
              project={p}
              localSaved={saved}
              unsavedGuest={dirtyGuest.current}
              savePending={savePending}
              checkGuest={checkGuest}
              interrupted={interrupted}
              load={load}
              create={() => open("create")}
              studio={openStudio}
              importFile={() => openFile.current?.click()}
              help={() => open("help")}
              onLock={(value) => {
                locked.current = value;
              }}
            />
          )}
          {span && (panel==="span" || panel==="midi") &&
            <SpanFields proposal={span} confirm={applySpan}
              cancel={()=>{if(panel==="midi"){setSpan(null);setIssue("");}else open(null);}}/>}
          {panel === "midi" && <MidiKeyboard input={input} position={inst.name+" · Compasso "+printedNumber+" · Tempo "+editing.beat+" · "+editing.voice}
            onMessage={msg=>{
              if (span || msg.length!==3 || (msg[0]!>>4)!==9 || !msg[2] || msg[2]!>127 || msg[1]!>127) return;
              try {
                setIssue("");
                if (!inst.kit && reviewDuration(pos,{...input,rest:false},msg[1]!,false,true)) return;
                flushSync(()=>change(d=>stepInput(d,pos,msg,input)));
              } catch (err) { fail(err); }
            }}/>}
          {panel === "create" && <NewScoreFields key={account?.id??"local"} current={p} owner={account}/>}
          {panel === "instruments" && <Players p={p} id={part.id} owner={account} key={part.id}
            onMove={delta=>{try{change(d=>movePart(d,part.id,delta));}catch(err){fail(err);}}}
            onSelect={id=>chooseStaff(id,count-1)}
            onOpen={open}/>}
          {panel==="assignments" && <PlayerAssignments p={p} partId={part.id} index={count-1}
            onApply={({project})=>{ remember({p:project,pos}); open(null); }} onCancel={()=>open(null)}/>}
          {panel==="tuning" && <CourseTuning p={p} id={part.id} pos={pos}/>}
          {panel==="hit" && <Percussion p={p} partId={part.id} pos={pos} volume={volume} pause={player.pause}/>}
          {panel === "mixer" && <Mixer p={p} volume={volume} settings={rehearsal} current={count-1} selection={pos.ids} onIsolate={player.pause}
            onJump={index=>{open(null);jump(staff.id,index,voice,[0,1]);}}/>}
          {panel==="tuplet" && <TupletFields bar={printedNumber} voice={voice+1}/>}
          {panel==="events" && <EventInspector p={p} pos={pos}
            paused={paused && {...paused,editing:inst.name+". "+editing.place}} go={(target,edit)=>{
            if (player.paused) stop();
            mode("select");
            if (edit==="pitch") {
              const instrument=instrumentFor(p,staffOf(p,target.voiceId).id);
              const shift=display.layouts.view==="written" ? instrument.writtenOffset : 0;
              setByDegree(true);
              setPitch(Math.min(127,Math.max(0,previewAnchor(p,target,shift))));
            }
            focusCursor.current=true;
            select(target);
            open(edit??null);
          }}/>}
          {panel==="position" && <PositionFields bars={ms} index={count-1} voice={voice} at={pos.start} instrument={inst.name}/>}
          {panel==="polyphony" && <Polyphony p={p} staffId={staff.id} index={count-1} voice={voice}
            start={pos.start} onSelect={pos=>{select(pos);open(null);}} onCancel={()=>open(null)}
            onApply={({project,voiceId,start,ids})=>{
              try {
                change(d=>{
                  d.score=structuredClone(project.score);
                  d.score.revision=p.score.revision;
                  return {voiceId,start,ids};
                });
                open(null);
              } catch(err) { fail(err); }
            }}/>}
          {panel==="region" && <Region p={p} staffId={staff.id} index={count-1} voice={voice}
            start={pos.start} onCancel={()=>open(null)} onApply={({project,voiceId,start,ids})=>{
              try {
                change(d=>{
                  d.score=structuredClone(project.score);
                  d.score.revision=p.score.revision;
                  return {voiceId,start,ids};
                });
                open(null);
              } catch(err) { fail(err); }
            }}/>}
          {panel==="measures" && <Measures p={p} index={count-1} staffId={staff.id} onCancel={()=>open(null)}
            onApply={({project,index})=>{
              try {
                change(d=>{
                  d.score=structuredClone(project.score);
                  d.layouts=structuredClone(project.layouts);
                  const bar=staffs(d.score).find(s=>s.id===staff.id)!.measures[index]!;
                  return {voiceId:(bar.voices[voice]??bar.voices[0]!).id,start:[0,1],ids:[]};
                });
                open(null);
              } catch(err) { fail(err); }
            }}/>}
          {printPages && (
            <div className="page-settings">
              <p>
                Folha {layoutFor(p,partId).paper??"A4"} · {printPages.length} {printPages.length === 1 ? "página" : "páginas"}
              </p>
              {printPages.length > 1 && (
                <p>O exercício {printPages[1]![0]!.group + 1} é o primeiro a ocupar a página seguinte.</p>
              )}
              <div className="row-controls">
                <Tool name="Reduzir" click={() => setZoom((z) => Math.max(60, z - 10))}>
                  <Minus />
                </Tool>
                <span>Zoom {zoom}%</span>
                <Tool name="Ampliar" click={() => setZoom((z) => Math.min(200, z + 10))}>
                  <Plus />
                </Tool>
              </div>
              <button type="button" className="outline" onClick={()=>{
                setContinuous(!continuous);
                open(null);
                requestAnimationFrame(()=>workspace.current?.querySelector(".staff-selection line")
                  ?.scrollIntoView({block:"center",inline:"nearest",behavior:"instant"}));
              }}>{continuous?"Leitura em páginas":"Leitura contínua"}</button>
              <Tool name="Compassos" cls="outline" click={()=>open("measures")}>
                <Plus size={17}/> Compassos
              </Tool>
              {mobile && <Tool name="Entrada MIDI" cls="outline" click={()=>open("midi")}>
                <KeyboardMusic size={18}/>Entrada MIDI
              </Tool>}
              <Tool name="Região" cls="outline" click={()=>open("region")}>Região</Tool>
              <Tool name="Filtrar e fundir vozes" cls="outline" click={()=>open("polyphony")}>
                Filtrar e fundir vozes
              </Tool>
              <Tool name="Músicos e trocas" cls="outline" click={()=>open("assignments")}>
                Músicos e trocas
              </Tool>
              <Indication project={p} partId={partId} event={point.e} onPlace={rule=>{
                try {change(d=>placeIndication(d,partId,rule));open(null);}
                catch(err){fail(err);}
              }}/>
              <LayoutSettings p={p} partId={partId}
                onApply={form=>{try{change(d=>updateLayout(d,partId,form));open(null);}catch(err){fail(err);}}}
                onReset={()=>{try{change(d=>applyOverride(d,partId,null));open(null);}catch(err){fail(err);}}}/>
              <Exercises p={p} staffId={staff.id} partId={partId} change={change}
                listen={(first,last)=>{open(null);player.playRange(first,last);}}/>
              <Tool name="Formar acorde na seleção" click={promptPitch}>
                <KeyboardMusic />
                Formar acorde na seleção
              </Tool>
              <Tool name="Minhas partituras" click={() => shelf()}>
                <Library />
                Minhas partituras
              </Tool>
            </div>
          )}
          {panel === "export" && <ExportPanel reveal={revealProof} revisit={revisit}
            p={display} nativeProject={p} partId={partId} account={account} delivery={delivery} mix={rehearsal.mix}
            confirmed={account?.sync.confirmedRevision(p.score.id)}
            close={()=>{setRevisit(null);open(null);}} drive={()=>shelf("Drive")} layout={()=>open("settings")}
            print={()=>{open(null);window.setTimeout(()=>window.print(),100);}}/>}
          {panel === "help" && (
            <>
              <KeySettings config={keyConfig} onChange={setKeyConfig}/>
              <p>
                Toque numa pausa para inserir a duração ativa. Toque numa nota para selecioná-la. Arraste um
                sinal até a pauta ou escolha uma aba e toque no símbolo.
              </p>
              <dl>
                {[
                  ["Ctrl / ⌘ K", "Buscar símbolo"],
                  ["Alt + 1 a 8", "Abrir a aba pela posição"],
                  ["Alt + clique", "Adicionar ou remover favorito"],
                  ["Alt + Enter", "Alternar favorito do símbolo em foco"],
                  ["Esc", "Selecionar"],
                  ...(visibleKey(keyConfig,"mode-note")?[[visibleKey(keyConfig,"mode-note")!, "Escrever"]]:[]),
                  ...([["duration-4","Semínima"],["mode-rest","Alternar pausa"],["dots-1","Alternar ponto de aumento"]]
                    .flatMap(([id,label])=>{
                      const key=visibleKey(keyConfig,id!);
                      return key?[[key,label!]]:[];
                    })),
                  ["Shift + clique ou ← →", "Estender ou encurtar o trecho"],
                  ["Ctrl / ⌘ + clique", "Alternar um evento da seleção"],
                  ["← →", "Percorrer eventos"],
                  ["Enter", "Propriedades do evento selecionado na pauta"],
                  ["↑ ↓", "Na pausa em Escrever, prévia por grau. Na seleção de notas, semitom. Shift muda a oitava."],
                  ["Shift + clique", "Marcar os extremos da seleção"],
                  ["Ctrl / ⌘ C, V", "Copiar e colar na pausa"],
                  ["Delete", "Apagar ou ocultar pausa"],
                  ["Ctrl / ⌘ Z", "Desfazer · Shift para refazer"],
                  ["Espaço", "Reproduzir, pausar ou continuar"],
                ].map(([k, v]) => (
                  <div key={v}>
                    <dt>{k}</dt>
                    <dd>{v}</dd>
                  </div>
                ))}
              </dl>
              {import.meta.env.PROD && <a className="license-link" href="#licencas">Licenças · LAME LGPLv3</a>}
              <p>
                {commands.length} comandos. Marque os mais usados com a estrela para reuni-los em Favoritos.
              </p>
            </>
          )}
          {panel === "tempo" && <Pulse p={p} index={count-1} current={pulse} event={point.e}/>}
          {panel === "pickup" && (
            <label>
              Duração da anacruse
              <select name="value" defaultValue="16">
                {[2, 4, 8, 16, 32].map((n) => (
                  <option key={n} value={n}>
                    1/{n}
                  </option>
                ))}
                {ms[0]!.pickup && <option value="">Completar o compasso</option>}
              </select>
            </label>
          )}
          {panel === "transpose" && <Transpose p={p} partId={part.id} index={count-1}/>}
          {panel === "chord" && <ChordFields event={point.e} instrument={inst}/>}
          {panel === "lyric" && <LyricFields score={p.score} breaks={p.layouts.breaks} voiceId={point.v.id} event={point.e}/>}
          {simpleText && (
            <label>
              {titles[panel]}
              <input
                name="value"
                autoFocus
                maxLength={panel === "heading" ? 120 : 80}
                onFocus={(e) => e.target.select()}
                defaultValue={
                  panel === "heading" ? layoutFor(p,partId).heading :
                  panel === "renameExercise" ? blocks[exerciseIndex]!.block.title :
                  panel === "rename"
                    ? p.score.title
                    : panel === "rehearsal"
                      ? point.m.rehearsal
                      : panel === "text"
                        ? point.e.text
                        : point.e.kind === "note"
                          ? point.e.chord
                          : ""
                }
              />
            </label>
          )}
          {(panel === "pitch" || panel === "addPitch") && (
            <PitchPreview pitch={pitch} setPitch={setPitch} offset={offset} tonal={attributes.key}
              concertKey={preceding.find(m=>m.key)?.key ?? "C"} byDegree={byDegree}/>
          )}
          {issue && <p role="alert">{issue}</p>}
          {!account && dirtyGuest.current && (panel === "create" || panel === "import") && (
            <button type="button" className="outline" onClick={event => {
              try {
                savePending();
                if (panel === "create") event.currentTarget.form?.querySelector<HTMLInputElement>("input[name=title]")?.focus();
                else event.currentTarget.form?.querySelector<HTMLButtonElement>(".modal-heading button")?.focus();
              } catch (error) { fail(error); }
            }}>
              <Save size={18} /> Salvar edição pendente
            </button>
          )}
          {!["export", "import", "settings", "library", "help", "midi", "measures", "span", "region", "polyphony", "events", "assignments"].includes(panel) && (
            <div className="modal-actions">
              <button type="button" onClick={() => open(null)}>
                Cancelar
              </button>
              <button className="primary" type="submit">
                {panel === "create" ? "Criar partitura" : "Confirmar"}
              </button>
            </div>
          )}
        </Modal>
      )}
    </div>
  );
}
