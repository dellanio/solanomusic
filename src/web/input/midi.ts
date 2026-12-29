import type { Project } from "../../core/archive";
import { mapStaffs } from "../../core/model";
import { ensureVoice } from "../../core/voices";
import { compare, sum } from "../../core/time";
import { duration, put, type Input, type Position } from "../edit";
import { instrumentFor, lengthOf, locate, staffOf } from "../music";
import { setHit } from "../../core/instruments/kit";

/** Cada mensagem Note On consome a figura escolhida, independentemente do tempo de tecla. */
export function stepInput(p: Project, pos: Position, message: ArrayLike<number>, input: Input): Position | undefined {
  const status = message[0], key = message[1], velocity = message[2];
  if (message.length !== 3 || status === undefined || key === undefined || velocity === undefined ||
      ![status, key, velocity].every(Number.isInteger) || status < 0x90 || status > 0x9f ||
      key < 0 || key > 127 || velocity < 1 || velocity > 127) return;
  const staff = staffOf(p,pos.voiceId);
  const instrument = instrumentFor(p,staff.id);
  const hit = instrument.kit?.find(item => (item.input ?? item.midi) === key);
  if (instrument.kit && !hit) throw new Error("A tecla não está no mapa deste instrumento.");
  const cursor = locate(p,pos.voiceId,pos.start);
  const index = staff.measures.indexOf(cursor.m);
  const ordinal = hit?.voice !== undefined ? hit.voice - 1 : cursor.m.voices.indexOf(cursor.v);
  let work = p;
  if (hit?.voice !== undefined && !cursor.m.voices[ordinal]) {
    // Em mapas antigos a voz indicada pode ainda não existir. A escrita
    // atinge só a camada nova. Se a figura não couber, descarte o rascunho.
    const parts = mapStaffs(p.score, line => line === staff
      ? line.measures.map(m => ({ ...m, voices: m.voices.slice() }))
      : line.measures);
    work = { ...p, score: { ...p.score, parts } };
    ensureVoice(work, staff.id, hit.voice);
  }
  const bars = work === p ? staff.measures : staffOf(work,pos.voiceId).measures;
  const voiceId = bars[index]!.voices[ordinal]!.id;
  const {m,v,e} = locate(work,voiceId,pos.start);
  if (e.kind === "note") throw new Error("Posição ocupada. Selecione uma pausa ou use Formar acorde.");
  const result = put(work,{...pos,voiceId},{...input,rest:false},hit?.midi ?? key);
  const event = locate(work,result.voiceId,result.start).e;
  if (hit && event.kind === "note") setHit(instrument,event,hit.id);
  const start = sum([event.start, event.tuplet ? event.duration : duration(input)]);
  if (work !== p) staff.measures = bars;
  if (compare(start,lengthOf(m)) < 0) return {voiceId:v.id, start, ids:[]};
  const following = bars[index + 1];
  if (following && !following.voices[ordinal] && hit?.voice !== undefined)
    ensureVoice(p, staff.id, hit.voice);
  const next = following?.voices[ordinal];
  return next ? {voiceId:next.id, start:[0,1],ids:[]} : result;
}

export async function connectMidi(
  request: (() => Promise<MIDIAccess>) | undefined,
  onNote: (message: Uint8Array) => void,
  onInputs?: (count: number) => void,
) {
  if (!request) throw new Error("Web MIDI indisponível. Use o teclado virtual ou digite as notas.");
  let access: MIDIAccess;
  try { access = await request(); }
  catch { throw new Error("Acesso MIDI recusado ou indisponível. Use o teclado virtual ou digite as notas."); }
  const active = new Set<MIDIInput>();
  function note(this: MIDIInput, event: MIDIMessageEvent) {
    // Uma última mensagem pode chegar antes do aviso de desconexão.
    if (this.state === "connected" && event.data) onNote(event.data);
  }
  function refresh() {
    const previous = active.size;
    const connected = new Set<MIDIInput>();
    access.inputs.forEach(device => {
      if (device.state === "connected") connected.add(device);
    });
    // Um cabo recolocado pode fornecer outro objeto com o mesmo identificador.
    for (const device of active) {
      if (!connected.has(device)) {
        device.removeEventListener("midimessage",note);
        active.delete(device);
      }
    }
    for (const device of connected) {
      if (!active.has(device)) {
        active.add(device);
        device.addEventListener("midimessage",note);
      }
    }
    if (active.size !== previous) onInputs?.(active.size);
  }
  refresh();
  // A autorização também vale para a primeira entrada conectada depois.
  if (!active.size) onInputs?.(0);
  access.addEventListener("statechange",refresh);
  return () => {
    access.removeEventListener("statechange",refresh);
    for (const device of active) device.removeEventListener("midimessage",note);
    active.clear();
  };
}
