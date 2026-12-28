import type { Project } from "../core/archive";
import { tailSeconds, type AudioNote, type PlaybackOptions } from "../core/play/plan";
import { audiblePulses, outputPlan, prepareStudy, type Click, type StudyOptions } from "../core/play/study";
import { lightNotes } from "./audio/light";

export { audioPlan, resolveMix, tailSeconds, type AudioNote, type Mix, type PlaybackOptions } from "../core/play/plan";
export { expandRoute } from "../core/play/route";
export { midiBytes } from "../core/play/midi";

export function synth(
  ctx: BaseAudioContext,
  note: AudioNote,
  time: number,
  volume: number,
  light: boolean,
  tail = 0,
) {
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  const frequency = 440 * 2 ** ((note.midi - 69) / 12);
  const peak = (note.gain * volume * note.velocity) / 127;
  const duration = note.end - note.start;
  const length = note.percussion ? Math.min(duration, 0.14) : duration;
  const sine = light || note.percussion || (note.program >= 72 && note.program < 80)
    || (note.program >= 52 && note.program <= 54);
  osc.type = sine ? "sine" : "triangle";
  if (note.percussion) {
    osc.frequency.setValueAtTime(Math.min(18000, 3 * frequency), time);
    osc.frequency.exponentialRampToValueAtTime(frequency, time + length);
  } else {
    osc.frequency.setValueAtTime(frequency, time);
  }
  const attack = Math.min(length / 4, 0.009);
  const release = Math.min(length / 3, 0.06);
  const sustain = note.percussion || note.program < 8 || (note.program >= 24 && note.program < 32)
    ? 0.24 : 0.83;
  const stop = time + length + (note.percussion ? 0 : tail);
  amp.gain.setValueAtTime(0, time);
  amp.gain.linearRampToValueAtTime(peak, time + attack);
  amp.gain.linearRampToValueAtTime(peak * sustain, time + length - release);
  amp.gain.linearRampToValueAtTime(0, stop);
  osc.connect(amp);
  if (note.pan) {
    const pan = ctx.createStereoPanner();
    pan.pan.setValueAtTime(note.pan, time);
    amp.connect(pan);
    pan.connect(ctx.destination);
  } else {
    amp.connect(ctx.destination);
  }
  osc.start(time);
  osc.stop(stop);
  return osc;
}

export type LiveOptions = StudyOptions & {
  onMeasure?: (index: number) => void;
  onIssue?: (message: string) => void;
  onInterrupted?: (message: string) => void;
};
export type Player = (() => void) & {
  pause: () => void;
  resume: () => void;
  next: () => void;
  seek: (measure: number) => void;
  rewind: () => void;
};

const activate = "Ativar áudio. Confira a saída e toque em Reproduzir para tentar novamente.";

export function openOutput(message = activate) {
  try { return new AudioContext(); }
  catch { throw new Error(message); }
}

function click(ctx: BaseAudioContext, at: number, beat: Click, volume: number) {
  const source = ctx.createOscillator();
  const amp = ctx.createGain();
  source.frequency.setValueAtTime(beat.hz, at);
  amp.gain.setValueAtTime(0, at);
  amp.gain.linearRampToValueAtTime(beat.gain * volume, at + Math.min(0.002, beat.duration / 2));
  amp.gain.linearRampToValueAtTime(0, at + beat.duration);
  source.connect(amp);
  amp.connect(ctx.destination);
  source.start(at);
  source.stop(at + beat.duration);
}

// Cada visita soma a duração exata do ciclo. Não se concatena uma segunda
// cópia da obra nem se espera um temporizador para preparar a virada de B a A.
function* visits<T extends { start: number }>(items: T[], from: number, period: number, loop: boolean) {
  if (!items.length) return;
  let base = 0;
  do {
    for (const item of items) {
      const at = base + item.start;
      if (at >= from) yield { at, item };
    }
    base += period;
  } while (loop);
}

/** A chamada sem parâmetros do retorno continua sendo o comando Parar. */
export function play(
  p: Project,
  volume: number,
  onNote: (id: string | null) => void,
  startMeasure = 0,
  options: LiveOptions = {},
): Player {
  const plan = prepareStudy(p, { ...options, startMeasure: options.startMeasure ?? startMeasure });
  const notes = options.light ? lightNotes(plan.notes) : plan.notes;
  // O primeiro ornamento aciona o cursor da nota inteira. Avançar passa
  // ao próximo evento escrito, sem estacionar no meio da apojatura.
  const graceEnds = new Map<string, number>();
  let previousStart = -1;
  const onsets = notes.filter(note => {
    const continuation = graceEnds.get(note.id) === note.start;
    if (note.ornament) graceEnds.set(note.id, note.end);
    if (continuation || note.start === previousStart) return false;
    previousStart = note.start;
    return true;
  });
  const level = Math.min(1, Math.max(0, volume));
  const loop = !!options.loop;
  // O relógio pode avançar vários blocos na ativação. A antecedência maior
  // do modo leve também cobre pausas da interface, sem adiantar o cursor.
  const lead = options.light ? 0.125 : 0.06;
  const ahead = options.light ? 0.6 : 0.18;
  let context: AudioContext | undefined;
  let timer: number | undefined;
  let origin = 0;
  let anchor = -plan.countIn;
  let stopped = false;
  let lastJump = 0;
  let previewed = false;

  function position() {
    if (!context) return anchor;
    const current = Math.max(anchor, context.currentTime - origin);
    return loop && current >= plan.seconds ? current % plan.seconds : current;
  }
  function release() {
    if (timer !== undefined) window.clearInterval(timer);
    timer = undefined;
    const previous = context;
    context = undefined;
    if (previous) {
      previous.onstatechange = null;
      if (previous.state !== "closed") void previous.close();
    }
  }
  function stop() {
    if (stopped) return;
    stopped = true;
    release();
    window.removeEventListener?.("pagehide", stop);
    onNote(null);
  }
  function start(continuing = false) {
    const ctx = openOutput();
    context = ctx;
    origin = ctx.currentTime + lead - anchor;
    const queue = visits(notes, anchor, plan.seconds, loop);
    const heads = visits(onsets, anchor, plan.seconds, loop);
    const bars = visits(plan.bars, anchor, plan.seconds, loop);
    const beats = audiblePulses(plan, options, anchor);
    let sound = queue.next().value;
    let head = heads.next().value;
    let bar = bars.next().value;
    let beat = beats.next().value;
    // Quando o músico avança em pausa, move() já atualiza o cursor.
    // O som ainda deve entrar no instante escolhido ao continuar.
    if (previewed) {
      if (head && head.at === anchor) head = heads.next().value;
      if (bar && bar.at === anchor) bar = bars.next().value;
      previewed = false;
    }
    if (continuing && anchor > 0) {
      // Só a continuação recupera a porção restante de uma nota longa.
      // Um salto explícito encerra tudo o que começou antes do destino.
      for (const note of notes) {
        if (note.start >= anchor) break;
        if (note.start < lastJump) continue;
        if (note.end <= anchor || (note.percussion && anchor >= note.start + 0.14)) continue;
        const end = note.percussion ? Math.min(note.end, note.start + 0.14) : note.end;
        synth(ctx, { ...note, start: anchor, end }, origin + anchor, level, !!options.light);
      }
    }
    const activationLimit = performance.now() + 4000;
    function update() {
      if (context !== ctx) return;
      if (!activated && performance.now() >= activationLimit) return unavailable();
      const elapsed = ctx.currentTime - origin;
      const until = elapsed + ahead;
      while (sound && sound.at <= until) {
        synth(ctx, sound.item, origin + sound.at, level, !!options.light);
        sound = queue.next().value;
      }
      while (beat && beat.at <= until) {
        click(ctx, origin + beat.at, beat, level);
        beat = beats.next().value;
      }
      while (context === ctx) {
        if (bar && bar.at <= elapsed && (!head || bar.at <= head.at)) {
          options.onMeasure?.(bar.item.index);
          bar = bars.next().value;
        } else if (head && head.at <= elapsed) {
          onNote(head.item.id);
          head = heads.next().value;
        } else break;
      }
      if (context === ctx && !loop && elapsed >= plan.seconds) stop();
    }
    function unavailable() {
      if (context !== ctx) return;
      if ((activated || continuing) && options.onInterrupted) {
        pause();
        options.onInterrupted("Saída de áudio interrompida. Confira o dispositivo e toque em Continuar.");
        return;
      }
      stop();
      options.onIssue?.(activate);
    }
    let activated = ctx.state === "running";
    ctx.onstatechange = () => {
      if (ctx.state === "running") activated = true;
      else if (activated || ctx.state === "closed") unavailable();
    };
    timer = window.setInterval(update, 30);
    if (ctx.state === "suspended") void ctx.resume().catch(unavailable);
    update();
  }
  function begin(continuing = false) {
    try { start(continuing); }
    catch (err) { stop(); throw err; }
  }
  function pause() {
    if (!context || stopped) return;
    if (loop && context.currentTime - origin >= plan.seconds) lastJump = 0;
    anchor = position();
    release();
  }
  function resume() {
    if (!stopped && !context) begin(true);
  }
  function move(time: number) {
    if (stopped) return;
    const running = !!context;
    release();
    anchor = lastJump = time;
    if (running) begin();
    else {
      previewed = true;
      const bar = plan.bars.find(b => b.start <= time && time < b.end);
      if (bar) options.onMeasure?.(bar.index);
      const target = onsets.find(note => note.start === time);
      if (target) onNote(target.id);
    }
  }
  function seek(measure: number) {
    const bar = plan.bars.find(item => item.index === measure);
    if (!bar) throw new Error("Compasso fora do trecho ou da ordem de execução.");
    move(bar.start);
  }
  function next() {
    const current = position();
    const target = onsets.find(note => note.start > current + 1e-8);
    if (target) move(target.start);
    else if (loop && onsets.length) move(onsets[0]!.start);
    else if (!onsets.length) {
      const nextBar = plan.bars.find(bar => bar.start > current + 1e-8);
      if (nextBar) move(nextBar.start);
      else if (loop) move(plan.bars[0]!.start);
      else stop();
    } else stop();
  }
  window.addEventListener?.("pagehide", stop);
  begin();
  return Object.assign(stop, { pause, resume, seek, next, rewind: () => move(0) });
}

/** O arquivo completo nunca herda solo, mudo ou redução de polifonia da prévia. */
export async function renderAudio(p: Project, options: PlaybackOptions = {}): Promise<AudioBuffer> {
  const { notes, seconds, clicks } = outputPlan(p, options);
  if (seconds > 600 || notes.length > 20000) {
    throw new Error("Para exportar áudio local, use até 10 minutos e 20 mil ataques por trecho.");
  }
  const rate = 44100;
  const context = new OfflineAudioContext(2, Math.ceil((seconds + tailSeconds) * rate), rate);
  for (const note of notes) {
    const tail = note.end === seconds ? tailSeconds : 0;
    synth(context, note, note.start, 1, !!options.light, tail);
  }
  for (const beat of clicks()) click(context, beat.at, beat, 1);
  return context.startRendering();
}
