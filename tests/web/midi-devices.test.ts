import { expect, test } from "vitest";
import { parseProject, readProject, writeProject } from "../../src/core/archive";
import { defaults, startAt } from "../../src/web/edit";
import { connectMidi, stepInput } from "../../src/web/input/midi";
import { createScore, writeAt } from "../../src/web/music";

function drum() {
  const p = createScore("Bumbo de ensaio", ["kit", "flute"], 2);
  const kit = p.score.parts[0]!;
  for (const m of kit.measures) m.voices = m.voices.slice(0, 1);
  // Um arquivo antigo pode ter uma voz de notação e o mapa de duas vozes.
  const hit = p.instruments[0]!.kit!.find(item => item.id === "kick")!;
  hit.input = 0;
  return p;
}

test("SM-39 · o ataque do bumbo cria a voz que falta e avança nela sem ocupar o lugar da outra mão", async () => {
  const p = drum();
  const kit = p.score.parts[0]!;
  const active = kit.measures[0]!.voices[0]!;
  writeAt(active, [3, 4], [1, 4], 42);
  const before = structuredClone(p);
  const pos = { ...startAt(p), start: [3, 4] as const };
  const next = stepInput(p, pos, [0x99, 0, 117], defaults);
  const [a,b] = p.score.parts[0]!.measures;
  expect(a!.voices).toHaveLength(2);
  expect(a!.voices[0]).toEqual(before.score.parts[0]!.measures[0]!.voices[0]);
  expect(a!.voices[1]!.events.at(-1)).toMatchObject({
    kind: "note", start: [3, 4], duration: [1, 4], hit: "kick", midi: 36, stem: "down",
  });
  expect(b!.voices).toHaveLength(2);
  expect(b!.voices[1]!.events).toEqual([expect.objectContaining({ kind: "rest", duration: [1, 1] })]);
  expect(next).toEqual({ voiceId: b!.voices[1]!.id, start: [0, 1], ids: [] });
  expect(p.score.parts[1]).toEqual(before.score.parts[1]);
  expect(p.instruments).toEqual(before.instruments);
  expect(p.score.revision).toBe(before.score.revision);
  expect(await readProject(await writeProject(p))).toEqual({ status: "ok", project: p });
});

test("SM-39 · um mapa com a voz de destino ausente na barra seguinte continua avançando ao cruzar a barra", () => {
  const p = drum();
  const [a,b] = p.score.parts[0]!.measures;
  const other = p.score.parts[1]!.measures[0]!.voices[1]!;
  a!.voices.push({ id: "bumbo", events: [{ ...other.events[0]!, id: "pausa-bumbo" }] });
  const input = parseProject(p);
  const next = stepInput(input, { ...startAt(input), start: [3, 4] }, [0x90, 0, 75], defaults);
  const following = input.score.parts[0]!.measures[1]!;
  expect(following.voices[0]).toEqual(b!.voices[0]);
  expect(next).toEqual({ voiceId: following.voices[1]?.id, start: [0, 1], ids: [] });
  expect(following.voices).toHaveLength(2);
});

test("SM-39 · uma entrada sem espaço ou sem ataque não deixa novas vozes no arquivo", () => {
  const p = drum();
  const before = structuredClone(p);
  const pos = startAt(p);
  for (const msg of [[0x89,0,100], [0x99,0,0], [0x99,128,1]]) {
    expect(stepInput(p,pos,msg,defaults)).toBeUndefined();
    expect(p).toEqual(before);
  }
  expect(() => stepInput(p,{...pos,start:[7,8]},[0x99,0,100],defaults)).toThrow();
  expect(p).toEqual(before);
  expect(() => stepInput(p,pos,[0x99,127,1],defaults)).toThrow(/mapa/i);
  expect(p).toEqual(before);
});

test("SM-39 · só escutar dispositivos ativos, anunciar perda e reconexão e remover os ouvintes ao fechar", async () => {
  const a = Object.assign(new EventTarget(), { state: "connected" });
  const b = Object.assign(new EventTarget(), { state: "disconnected" });
  const access = Object.assign(new EventTarget(), { inputs: new Map([["a",a], ["b",b]]) });
  const states: number[] = [];
  const keys: number[] = [];
  const emit = (port: EventTarget, key: number) =>
    port.dispatchEvent(Object.assign(new Event("midimessage"), { data: Uint8Array.of(144, key, 85) }));
  const refresh = () => access.dispatchEvent(new Event("statechange"));
  const connect: (
    request: () => Promise<MIDIAccess>, onNote: (data: Uint8Array) => void, onAvailability: (count: number) => void
  ) => Promise<() => void> = connectMidi;
  const stop = await connect(async () => access as unknown as MIDIAccess, data => keys.push(data[1]!), n => states.push(n));
  emit(a, 60);
  emit(b, 64);
  refresh();
  emit(a, 62);
  a.state = "disconnected";
  refresh();
  emit(a, 65);
  b.state = "connected";
  refresh();
  emit(b, 67);
  a.state = "connected";
  refresh();
  emit(a, 69);
  stop();
  stop();
  b.state = "disconnected";
  refresh();
  emit(a, 71);
  expect(keys).toEqual([60, 62, 67, 69]);
  expect(states).toEqual([1, 0, 1, 2]);
});

test("SM-39 · aguardar a primeira entrada, ignorar mensagens atrasadas e aceitar substituição de porta com o mesmo ID", async () => {
  const first = Object.assign(new EventTarget(), { state: "connected" });
  const next = Object.assign(new EventTarget(), { state: "connected" });
  const access = Object.assign(new EventTarget(), { inputs: new Map<string, typeof first>() });
  const states: number[] = [];
  const notes: number[] = [];
  const refresh = () => access.dispatchEvent(new Event("statechange"));
  const attack = (port: EventTarget, note: number) =>
    port.dispatchEvent(Object.assign(new Event("midimessage"), { data: Uint8Array.of(144,note,100) }));
  const stop = await connectMidi(async () => access as unknown as MIDIAccess,
    bytes => notes.push(bytes[1]!), count => states.push(count));
  expect(states).toEqual([0]);
  access.inputs.set("teclado",first);
  refresh();
  refresh();
  attack(first,60);
  first.state = "disconnected";
  attack(first,61);
  access.inputs.set("teclado",next);
  refresh();
  attack(first,62);
  attack(next,63);
  access.inputs.clear();
  refresh();
  stop();
  access.inputs.set("teclado",next);
  refresh();
  attack(next,64);
  expect(notes).toEqual([60,63]);
  expect(states).toEqual([0,1,0]);
});
