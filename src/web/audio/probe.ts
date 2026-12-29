import type { Project } from "../../core/archive";
import { soundProfile, type Mix } from "../../core/play/mix";
import { staffMeasures } from "../../core/play/route";
import { openOutput, synth, type AudioNote } from "../playback";

type Part = Project["score"]["parts"][number];

function firstPitch(part: Part) {
  for (const line of staffMeasures(part)) for (const measure of line) {
    for (const voice of measure.voices) for (const event of voice.events) {
      if (event.kind === "note") return event.midi;
    }
  }
}

/** O teste ignora o mudo e os solos sem editar o canal nem a partitura. */
export function probeChannel(
  p: Project, part: Part, strip: Mix[string], master: number, light: boolean,
  isolate: () => void, finish: (message: string) => void,
) {
  const id = strip.instrument ?? part.instrumentId;
  const choice = p.instruments.find(instrument => instrument.id === id);
  if (!choice) throw new Error("Timbre removido. Escolha outro timbre de ensaio.");
  const profile = soundProfile(p, id);
  if (profile.sound === "none" && !light) {
    throw new Error("Sem timbre para " + profile.name + ". Escolha um substituto ou marque Modo leve.");
  }
  if (master <= 0) throw new Error("Aumente o volume geral para ouvir o teste.");

  const pitch = firstPitch(part);
  const midi = pitch ?? choice.kit?.[0]?.midi ?? 60;
  const label = light ? "Guia do modo leve" : profile.name;
  const feedback = label + (pitch === undefined ? " · nota de referência" : " · primeira nota da faixa");
  isolate();
  return probe({
    id: "teste", partId: part.id, instrument: id, start: 0, end: 0.65,
    midi, percussion: profile.percussion, program: profile.program,
    velocity: 77, gain: 0.3 * (strip.volume === 0 ? 0.35 : strip.volume ?? 1), pan: strip.pan ?? 0,
  },master,light,feedback,"Testar",finish);
}

/** O mapa recebe a chave de saída da técnica, mesmo ao pré-escutar uma edição. */
export function probeHit(midi:number, volume:number, finish:(message:string)=>void) {
  if (volume<=0) throw new Error("Aumente o volume geral para ouvir o golpe.");
  return probe({
    id:"golpe", partId:"bateria", instrument:"kit", start:0, end:0.65,
    midi, percussion:true, program:0, velocity:77, gain:0.3, pan:0,
  },volume,false,"Golpe MIDI "+midi,"Pré-escutar golpe",finish);
}

function probe(note:AudioNote,master:number,light:boolean,feedback:string,action:string,finish:(message:string)=>void) {
  const activate = "Ativar áudio. Confira a saída e toque em "+action+" para tentar novamente.";
  const ctx = openOutput(activate);
  let started = ctx.state === "running";
  let closed = false;
  let timer: number | undefined;
  let source: OscillatorNode | undefined;
  const cancel = () => {
    if (closed) return;
    closed = true;
    window.removeEventListener("pagehide", cancel);
    if (timer !== undefined) window.clearTimeout(timer);
    if (source) {
      source.onended = null;
      source.disconnect();
    }
    ctx.onstatechange = null;
    if (ctx.state !== "closed") void ctx.close().catch(() => undefined);
  };
  function unavailable() {
    if (closed) return;
    cancel();
    finish(started ? "Teste interrompido. Confira a saída de áudio e tente novamente." : activate);
  }
  try {
    const at = ctx.currentTime + 0.025;
    source = synth(ctx,note,at,master,light);
    source.onended = () => {
      if (closed) return;
      cancel();
      finish("Teste concluído. " + feedback + ".");
    };
    window.addEventListener("pagehide", cancel);
    ctx.onstatechange = () => {
      if (ctx.state === "running") started = true;
      else if (started || ctx.state === "closed") unavailable();
    };
    timer = window.setTimeout(unavailable, 3000);
    if (ctx.state === "suspended") void ctx.resume().catch(unavailable);
    return { cancel, feedback };
  } catch (error) {
    cancel();
    throw error;
  }
}
