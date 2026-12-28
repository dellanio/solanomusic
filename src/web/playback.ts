import type { Project } from "../core/archive";
import { audioPlan, tailSeconds, type AudioNote, type PlaybackOptions } from "../core/play/plan";
import { lightNotes } from "./audio/light";

export { audioPlan, resolveMix, tailSeconds, type AudioNote, type Mix, type PlaybackOptions } from "../core/play/plan";
export { expandRoute } from "../core/play/route";
export { midiBytes } from "../core/play/midi";

function synth(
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
}

/** Agenda apenas a janela seguinte para que interromper não deixe notas pendentes. */
export function play(
  p: Project,
  volume: number,
  onNote: (id: string | null) => void,
  startMeasure = 0,
  options: PlaybackOptions = {},
): () => void {
  const plan = audioPlan(p, { scope: "current", ...options, startMeasure });
  const notes = options.light ? lightNotes(plan.notes) : plan.notes;
  const context = new AudioContext();
  // O relógio do Web Audio pode avançar vários blocos durante a ativação.
  // No modo leve, antecipamos também a fila para tolerar pausas da interface.
  // Os cursores continuam seguindo o relógio, sem herdar essa antecipação.
  const origin = context.currentTime + (options.light ? 0.125 : 0.06);
  const ahead = options.light ? 0.6 : 0.18;
  const level = Math.min(1, Math.max(0, volume));
  let scheduled = 0;
  let cursor = 0;
  let stopped = false;
  function stop() {
    if (stopped) return;
    stopped = true;
    window.clearInterval(timer);
    void context.close();
    onNote(null);
  }
  function update() {
    const elapsed = context.currentTime - origin;
    if (elapsed >= plan.seconds) return stop();
    while (scheduled < notes.length && notes[scheduled]!.start <= elapsed + ahead) {
      const note = notes[scheduled++]!;
      synth(context, note, origin + note.start, level, !!options.light);
    }
    while (cursor < notes.length && notes[cursor]!.start <= elapsed) {
      const note = notes[cursor++]!;
      if (note.start !== notes[cursor - 2]?.start) onNote(note.id);
    }
  }
  const timer = window.setInterval(update, 30);
  if (context.state === "suspended") void context.resume().catch(stop);
  update();
  return stop;
}

/** O arquivo completo nunca herda solo, mudo ou redução de polifonia da prévia. */
export async function renderAudio(p: Project, options: PlaybackOptions = {}): Promise<AudioBuffer> {
  const { notes, seconds } = audioPlan(p, options);
  if (seconds > 600 || notes.length > 20000) {
    throw new Error("Para exportar áudio local, use até 10 minutos e 20 mil ataques por trecho.");
  }
  const rate = 44100;
  const context = new OfflineAudioContext(2, Math.ceil((seconds + tailSeconds) * rate), rate);
  for (const note of notes) {
    const tail = note.end === seconds ? tailSeconds : 0;
    synth(context, note, note.start, 1, !!options.light, tail);
  }
  return context.startRendering();
}
