import { useEffect, useRef, useState } from "react";
import { Pause, Play, SkipForward, Square } from "lucide-react";
import type { Project } from "../../core/archive";
import { partFor, staffs } from "../../core/model";
import type { Fraction } from "../../core/time";
import type { Rehearsal } from "../ensemble/Mixer";
import { play, type Player } from "../playback";

type Cursor = { voiceId: string; start: Fraction };
type Mark = { id: string; index: number; measureId: string; cursor: Cursor };
type Attack = Mark & { partId: string };

// A página pode estar reservada no papel, mas ainda sem a pauta desenhada.
// Rolamos só a partitura, sem deslocar o foco do comando acionado pelo músico.
function follow(mark: Mark) {
  const area = document.querySelector<HTMLElement>(".workspace");
  if (!area) return;
  let frame = 0;
  let attempt = 0;
  function reveal() {
    if (!area) return;
    const head = area.querySelector('[data-event-id="' + mark.id + '"]');
    const target = head ?? area.querySelector('[data-measure-id="' + mark.measureId + '"]');
    if (target) {
      const bounds = area.getBoundingClientRect();
      const box = target.getBoundingClientRect();
      if (box.top < bounds.top || box.bottom > bounds.bottom ||
          box.left < bounds.left || box.right > bounds.right)
        target.scrollIntoView({ block: "nearest", inline: "nearest" });
      return;
    }
    if (!attempt) {
      const number = mark.index + 1;
      const page = Array.from(area.querySelectorAll<HTMLElement>("article[data-first-bar]")).find(
        el => Number(el.dataset.firstBar) <= number && number <= Number(el.dataset.lastBar),
      );
      page?.scrollIntoView({ block: "start", inline: "nearest" });
    }
    if (++attempt < 12) frame = requestAnimationFrame(reveal);
  }
  reveal();
  return () => cancelAnimationFrame(frame);
}

export function usePlayer(
  p: Project, volume: number, settings: Rehearsal, current: number,
  notify: (text: string) => void, staffId: string, partId?: string,
) {
  const session = useRef<Player | null>(null);
  const [mode, setMode] = useState<"stopped" | "playing" | "paused">("stopped");
  const [head, setMark] = useState<{ projection: Mark; attack: Attack | undefined } | null>(null);
  // Na grade, seguir o evento real. Numa parte isolada, projetar o tempo se o
  // ataque vier de outra parte, sem selecionar uma nota ou pausa alheia.
  const mark = head?.attack && (!partId || head.attack.partId === partId) ? head.attack : head?.projection;
  useEffect(() => () => { session.current?.(); }, [p.score, settings, volume, staffId]);
  useEffect(() => {
    if (settings.follow && mark) return follow(mark);
  }, [mark, settings.follow]);

  function stop() {
    session.current?.();
    session.current = null;
    setMode("stopped");
    setMark(null);
  }
  function pause() {
    if (!session.current || mode !== "playing") return;
    session.current.pause();
    setMode("paused");
  }
  function fail(error: unknown) {
    stop();
    notify(error instanceof Error ? error.message : "Ative o áudio e confira a saída de som.");
  }
  function startPlayback(range=settings.range, pulseOnly=false) {
    try {
      if (session.current) {
        if (mode === "paused") {
          session.current.resume();
          setMode("playing");
        } else {
          pause();
        }
        return;
      }
      if (!volume) throw new Error("Aumente o volume geral na Mixagem para ouvir.");
      const lines = staffs(p.score);
      const active = lines.find(staff => staff.id === staffId) ?? lines[0]!;
      const locations = new Map<string, Attack>();
      for (const line of lines) {
        const owner = partFor(p.score,line.id).id;
        line.measures.forEach((bar,index) => {
          for (const voice of bar.voices) {
            for (const event of voice.events) {
              if (event.kind === "note") locations.set(event.id,{
                id:event.id, index, measureId:bar.id, partId:owner,
                cursor:{voiceId:voice.id,start:event.start},
              });
            }
          }
        });
      }
      function markAt(index: number, attack?: Attack) {
        const bar = active.measures[index]!;
        const voice = bar.voices[0]!;
        const start = attack?.cursor.start ?? [0,1] as const;
        const projection = {
          id: attack?.id ?? voice.events[0]!.id, index,
          measureId: bar.id, cursor: {voiceId:voice.id,start},
        };
        setMark({projection,attack});
      }
      session.current = play(p, volume, id => {
        if (id === null) {
          session.current = null;
          setMark(null);
          setMode("stopped");
          return;
        }
        const point = locations.get(id);
        if (point) markAt(point.index, point);
      }, range?.from ?? current, {
        speed: settings.speed, loop: settings.loop, metronome: settings.metronome || pulseOnly,
        countIn: settings.countIn, guide: settings.guide, mix: settings.mix,
        light: settings.light, linear: settings.linear,
        ...(range ? { endMeasure: range.to } : {}),
        onMeasure: index => markAt(index), onIssue: notify,
        onInterrupted: message => {
          setMode("paused");
          notify(message);
        },
      });
      setMode("playing");
    } catch (error) { fail(error); }
  }
  function rewind() {
    try { session.current?.rewind(); }
    catch (error) { fail(error); }
  }
  function next() {
    try { session.current?.next(); }
    catch (error) { fail(error); }
  }

  return {
    active: mode !== "stopped", paused: mode === "paused", sounding: mark?.id ?? "",
    cursor: mark?.cursor, reading: head?.attack?.cursor ?? mark?.cursor,
    stop, pause, togglePlay:()=>startPlayback(), next, rewind,
    playRange(from:number,to:number){
      stop();
      const empty=!staffs(p.score).some(staff=>staff.measures.slice(from,to+1)
        .some(bar=>bar.voices.some(v=>v.events.some(e=>e.kind==="note"))));
      if (empty) notify("Exercício só com pausas. O metrônomo vai marcar os tempos.");
      startPlayback({from,to},empty);
    },
  };
}

export function Transport({ player }: { player: ReturnType<typeof usePlayer> }) {
  const main = useRef<HTMLButtonElement>(null);
  const label = !player.active ? "Reproduzir" : player.paused ? "Continuar" : "Pausar";
  return <>
    <button type="button" ref={main} className="transport" aria-label={label} title={label}
      onClick={player.togglePlay}>
      {player.active && !player.paused
        ? <Pause fill="currentColor" size={19}/> : <Play fill="currentColor" size={19}/>}
    </button>
    {player.active && <>
      <button type="button" aria-label="Parar" title="Parar" onClick={() => {
        player.stop();
        main.current?.focus({ preventScroll: true });
      }}><Square fill="currentColor" size={17}/></button>
      <button type="button" aria-label="Avançar evento" title="Avançar evento"
        onClick={player.next}><SkipForward fill="currentColor" size={19}/></button>
    </>}
  </>;
}
