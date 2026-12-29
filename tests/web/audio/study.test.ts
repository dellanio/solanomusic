import { afterEach, expect, test, vi } from "vitest";
import { audioPlan, midiBytes, play, type PlaybackOptions } from "../../../src/web/playback";
import { prepareStudy, pulses } from "../../../src/core/play/study";
import { probeChannel } from "../../../src/web/audio/probe";
import { reference } from "../../workers/audio/sample";

type Study = PlaybackOptions & {
  speed?: number;
  countIn?: boolean;
  metronome?: boolean;
  loop?: boolean;
  guide?: boolean;
  onMeasure?: (index: number) => void;
};
type Controls = (() => void) & {
  pause?: () => void;
  resume?: () => void;
  seek?: (measure: number) => void;
  next?: () => void;
  rewind?: () => void;
};

function score(bars: number) {
  const p = reference(bars);
  p.score.parts.length = 1;
  p.layouts.bpm = 120;
  return p;
}

// Relógio independente do temporizador da página. Cada dispositivo continua
// acessível após o fechamento, para flagrar callbacks ou filas antigas.
class Device {
  state = "running";
  currentTime = 0;
  destination = {};
  onstatechange: (() => void) | null = null;
  sources: { at: number; end: number; hz: number }[] = [];
  createOscillator() {
    const tone = { at: 0, end: 0, hz: 0 };
    return {
      frequency: { setValueAtTime(n: number) { tone.hz = n; }, exponentialRampToValueAtTime() {} },
      connect() {},
      start: (n: number) => { tone.at = n; this.sources.push(tone); },
      stop(n: number) { tone.end = n; },
    };
  }
  createGain() {
    return { gain: { setValueAtTime() {}, linearRampToValueAtTime() {} }, connect() {} };
  }
  async close() { this.state = "closed"; this.onstatechange?.(); }
}

function prepare(p: ReturnType<typeof score>, options: Study = {}) {
  const devices: Device[] = [];
  const timers = new Map<number, () => void>();
  const cursors: (string | null)[] = [];
  let serial = 0;
  vi.stubGlobal("AudioContext", class extends Device {
    constructor() { super(); devices.push(this); }
  });
  vi.stubGlobal("window", {
    setInterval(tick: () => void) { timers.set(++serial, tick); return serial; },
    clearInterval(id: number) { timers.delete(id); },
  });
  const handle: Controls = play(p, 1, id => cursors.push(id), 0, options);
  const device = () => devices.at(-1)!;
  const advance = (seconds: number) => {
    const d = device();
    const end = d.currentTime + seconds;
    while (d.currentTime < end) {
      d.currentTime = Math.min(end, d.currentTime + 0.025);
      for (const tick of [...timers.values()]) tick();
    }
  };
  return { handle, devices, timers, cursors, device, advance };
}

afterEach(() => { vi.unstubAllGlobals(); });

test("a velocidade de ensaio escala os extremos e cada andamento sem arredondar a partitura", () => {
  const p = score(2);
  p.layouts.bpm = 20;
  p.score.parts[0]!.measures[1]!.bpm = 320;
  const before = structuredClone(p);
  const normal = audioPlan(p);
  const midi = midiBytes(p);
  for (const speed of [25, 137, 200]) {
    const { device, handle, advance } = prepare(p, { speed });
    advance(normal.seconds * 100 / speed + 0.2);
    const [a, b] = device().sources;
    expect(a!.end - a!.at).toBeCloseTo(12 * 100 / speed, 8);
    expect(b!.end - b!.at).toBeCloseTo(0.75 * 100 / speed, 8);
    handle();
  }
  expect(p).toEqual(before);
  expect(audioPlan(p)).toEqual(normal);
  expect(midiBytes(p)).toEqual(midi);
});

test("uma velocidade impossível não abre o dispositivo", () => {
  for (const speed of [0, 24, 201, Number.NaN]) {
    expect(() => prepare(score(1), { speed })).toThrow(/velocidade/i);
  }
});

test("contagem de um compasso, acentos e metrônomo acompanham o andamento do trecho", () => {
  const p = score(2);
  for (const m of p.score.parts[0]!.measures) {
    m.meter = [3, 4];
    m.voices[0]!.events[0]!.duration = [3, 4];
  }
  p.score.parts[0]!.measures[1]!.bpm = 60;
  const { device, advance, cursors } = prepare(p, { countIn: true, metronome: true });
  advance(1.4);
  expect(cursors).toEqual([]);
  advance(5);
  const all = device().sources.sort((a, b) => a.at - b.at);
  const beats = all.filter(s => s.end - s.at < 0.1);
  expect(beats.map(b => Math.round(1000 * (b.at - beats[0]!.at)))).toEqual(
    [0, 500, 1000, 1500, 2000, 2500, 3000, 4000, 5000],
  );
  expect(beats[0]!.hz).toBeGreaterThan(beats[1]!.hz);
  expect(beats[3]!.hz).toBe(beats[0]!.hz);
  expect(cursors).toEqual(["n0", "n0-1", null]);
  expect(audioPlan(p).seconds).toBe(4.5);
});

test("em 6/8 o metrônomo marca duas semínimas pontuadas, sem entrar no arquivo", () => {
  const p = score(1);
  const m = p.score.parts[0]!.measures[0]!;
  m.meter = [6,8];
  m.voices[0]!.events[0]!.duration = [3,4];
  const options = { metronome: true, light: true };
  const { device, advance } = prepare(p, options);
  advance(2);
  const beats = device().sources.filter(s => s.end - s.at < 0.1);
  expect(beats).toHaveLength(2);
  expect(beats[1]!.at - beats[0]!.at).toBeCloseTo(0.75, 8);
  expect(audioPlan(p, options).notes).toHaveLength(1);
});

test("A–B temporário respeita a rota escrita e a opção linear sem nova contagem na volta", () => {
  const p = score(4);
  const bars = p.score.parts[0]!.measures;
  bars[1]!.bar = "repeatStart";
  bars[2]!.bar = "repeatEnd";
  const before = structuredClone(p);
  for (const linear of [false, true]) {
    const order: number[] = [];
    const options = { linear, startMeasure: 1, endMeasure: 2, loop: true, countIn: true,
      onMeasure: (index: number) => order.push(index) };
    const { advance, cursors, handle } = prepare(p, options);
    advance(10.2);
    expect(cursors).toEqual(["n0-1", "n0-2", "n0-1", "n0-2", "n0-1"]);
    expect(order).toEqual([1, 2, 1, 2, 1]);
    handle();
    expect(audioPlan(p, options).seconds).toBe(linear ? 4 : 8);
  }
  expect(p).toEqual(before);
});

test("o cursor de compasso atravessa a pausa inteira, sem inventar ataques", () => {
  const p = score(3);
  p.score.parts[0]!.measures[1]!.voices[0]!.events = [
    { id: "pausa", start: [0,1], duration: [1,1], kind: "rest", hidden: false },
  ];
  const order: number[] = [];
  const { advance, cursors } = prepare(p, { onMeasure: i => order.push(i) });
  advance(6.2);
  expect(order).toEqual([0, 1, 2]);
  expect(cursors).toEqual(["n0", "n0-2", null]);
});

test("voltar ao início usa A do trecho, cala as notas e conserva a pausa sem repetir a contagem", () => {
  const p = score(4);
  const order: number[] = [];
  const { handle, advance, cursors, timers, device } = prepare(p, {
    startMeasure: 1, endMeasure: 2, countIn: true, onMeasure: i => order.push(i),
  });
  advance(4.5);
  expect(order).toEqual([1, 2]);
  const first = device();
  handle.rewind?.();
  expect(first.state).toBe("closed");
  advance(0.2);
  expect(cursors).toEqual(["n0-1", "n0-2", "n0-1"]);
  expect(device().sources).toHaveLength(1);
  expect(order).toEqual([1, 2, 1]);
  handle.pause?.();
  handle.next?.();
  handle.rewind?.();
  expect(timers.size).toBe(0);
  expect(order).toEqual([1, 2, 1, 2, 1]);
  expect(cursors.slice(-2)).toEqual(["n0-2", "n0-1"]);
  handle.resume?.();
  advance(0.2);
  expect(device().sources).toHaveLength(1);
  expect(order).toEqual([1, 2, 1, 2, 1]);
  expect(cursors).toHaveLength(5);
  handle();
  expect(timers.size).toBe(0);
});

test("o primeiro diagnóstico de ativação vale também para a saída de teste", () => {
  const p = score(1);
  vi.stubGlobal("window", {});
  vi.stubGlobal("AudioContext", class {
    constructor() { throw new DOMException("not permitted by device X", "NotAllowedError"); }
  });
  expect(() => play(p, 1, () => {})).toThrow(/^Ativar áudio.*Reproduzir/);
  expect(() => probeChannel(p, p.score.parts[0]!, {}, 1, false, () => {}, () => {}))
    .toThrow(/^Ativar áudio.*testar/i);
});

test("pausar, continuar, avançar e buscar encerram a fila antiga sem perder a posição", () => {
  const p = score(4);
  const { advance, cursors, timers, device, handle } = prepare(p);
  advance(0.65);
  const first = device();
  const stale = [...timers.values()][0]!;
  handle.pause?.();
  expect(first.state).toBe("closed");
  expect(timers.size).toBe(0);
  expect(cursors).toEqual(["n0"]);
  handle.resume?.();
  first.currentTime = 20;
  stale();
  advance(1.6);
  expect(cursors).toEqual(["n0", "n0-1"]);
  const second = device();
  handle.next?.();
  expect(second.state).toBe("closed");
  advance(0.2);
  expect(cursors.at(-1)).toBe("n0-2");
  handle.seek?.(0);
  advance(0.2);
  expect(cursors.at(-1)).toBe("n0");
  const last = device();
  last.state = "closed";
  last.onstatechange?.();
  handle();
  expect(cursors).toEqual(["n0", "n0-1", "n0-2", "n0", null]);
  expect(timers.size).toBe(0);
});

test("uma cifra só recebe a tríade guia se o músico ativar a opção", () => {
  const p = score(1);
  const note = p.score.parts[0]!.measures[0]!.voices[0]!.events[0]!;
  if (note.kind !== "note") throw new Error("Falta a nota da cifra.");
  note.chord = "Am";
  const bare = prepare(p);
  expect(bare.device().sources).toHaveLength(1);
  bare.handle();
  const guided = prepare(p, { guide: true });
  expect(guided.device().sources).toHaveLength(4);
  guided.handle();
  expect(audioPlan(p).notes).toHaveLength(1);
});

test("buscar o oitavo compasso em 3/4 a 100 bpm não perde o ataque por arredondamento", () => {
  const p = score(9);
  p.layouts.bpm = 100;
  for (const m of p.score.parts[0]!.measures) {
    m.meter = [3,4];
    m.voices[0]!.events[0]!.duration = [3,4];
  }
  const { handle, device, advance, cursors } = prepare(p);
  handle.seek?.(7);
  advance(0.2);
  expect(cursors).toEqual(["n0-7"]);
  expect(device().sources).toHaveLength(1);
  handle();
});

test("7/8 com 2+2+3 e 3+2+2 separa a contagem, os acentos e as mudanças de andamento", () => {
  const p = score(2);
  const bars = p.score.parts[0]!.measures;
  for (const [i, m] of bars.entries()) {
    m.meter = [7,8];
    m.voices[0]!.events[0]!.duration = [7,8];
    Object.assign(m, { groups: i ? [3,2,2] : [2,2,3] });
  }
  bars[1]!.bpm = 60;
  const { device, advance } = prepare(p, { countIn: true, metronome: true });
  advance(7.2);
  const beats = device().sources.filter(s => s.end - s.at < 0.1);
  expect(beats.map(b => Math.round(1000 * (b.at - beats[0]!.at)))).toEqual([
    0,500,1000,1750,2250,2750,3500,5000,6000,
  ]);
  expect(beats.map(b => b.hz === beats[0]!.hz)).toEqual([
    true,false,false,true,false,false,true,false,false,
  ]);
  expect(audioPlan(p).seconds).toBe(5.25);
});

test("anacruse de 3 colcheias termina nos últimos grupos de 7/8 sem inventar tempo forte", () => {
  const p = score(2);
  const bars = p.score.parts[0]!.measures;
  for (const m of bars) {
    m.meter = [7,8];
    Object.assign(m, { groups: [3,2,2] });
    m.voices[0]!.events[0]!.duration = [7,8];
  }
  bars[0]!.pickup = [3,8];
  bars[0]!.voices[0]!.events[0]!.duration = [3,8];
  const { device, advance } = prepare(p, { metronome: true });
  advance(3);
  const beats = device().sources.filter(s => s.end - s.at < 0.1);
  const origin = device().sources.find(s => s.end - s.at > 0.1)!.at;
  expect(beats.map(b => Math.round(1000 * (b.at - origin)))).toEqual([250,750,1500,2000]);
  expect(beats[1]!.hz).toBeGreaterThan(beats[0]!.hz);
});

test("o conjunto lê os grupos da pauta silenciada e rejeita agrupamentos incompatíveis", () => {
  const p = reference(1);
  p.score.parts.length = 2;
  p.layouts.bpm = 120;
  const [a,b] = p.score.parts.map(part => part.measures[0]!);
  for (const m of [a!, b!]) {
    m.meter = [7,8];
    m.voices[0]!.events[0]!.duration = [7,8];
  }
  Object.assign(b!, { groups: [2,3,2] });
  const { device, advance } = prepare(p, { metronome: true, mix: { p1: { mute: true } } });
  advance(2);
  const beats = device().sources.filter(s => s.end - s.at < 0.1);
  expect(beats.map(b => Math.round(1000 * (b.at - beats[0]!.at)))).toEqual([0,500,1250]);
  for (const groups of [[2,2,3], [2,2], [1.5,2.5,3], [0,7], []]) {
    const attempt = structuredClone(p);
    Object.assign(attempt.score.parts[0]!.measures[0]!, { groups });
    expect(() => audioPlan(attempt)).toThrow(/compasso 1.*agrupamento/i);
  }
});

test("anacruse isolada antes do pulso não bloqueia a preparação do laço", () => {
  const p = score(1);
  const m = p.score.parts[0]!.measures[0]!;
  m.meter = [6,8];
  m.pickup = [1,8];
  m.voices[0]!.events[0]!.duration = [1,8];
  const options = { loop: true, metronome: true };
  const next = pulses(prepareStudy(p, options), options, 0).next();
  expect(next.done).toBe(true);
});

test("cada ornamento pertence ao ataque para avançar e o guia só entra com o acorde", () => {
  const p = score(2);
  const first = p.score.parts[0]!.measures[0]!.voices[0]!.events[0]!;
  Object.assign(first, { grace: [59,61], chord: "Am" });
  const plan = prepareStudy(p, { guide: true });
  const guide = plan.notes.filter(n => n.partId === "#guia");
  expect(guide).toHaveLength(3);
  expect(guide[0]!.start).toBeGreaterThan(0);
  const { handle, advance, cursors } = prepare(p);
  advance(0.08);
  handle.next?.();
  advance(0.2);
  expect(cursors).toEqual(["n0","n0-1"]);
  handle();
});

test("I10 · interromper a saída guarda a posição e recupera só o restante da nota", () => {
  const p = score(2);
  const messages: string[] = [];
  const options = { light: true, onInterrupted: (message: string) => messages.push(message) };
  const { handle, advance, timers, cursors, device } = prepare(p, options);
  advance(0.625); // 125 ms de antecedência e 500 ms da nota de dois segundos
  const first = device();
  const stale = first.onstatechange!;
  first.state = "suspended";
  stale();
  expect(first.state).toBe("closed");
  expect(timers.size).toBe(0);
  expect(cursors).toEqual(["n0"]);
  expect(messages.join(" ")).toMatch(/saída.*continuar/i);
  handle.resume?.();
  const current = device();
  expect(current).not.toBe(first);
  expect(current.sources).toHaveLength(1);
  const remaining = current.sources[0]!;
  expect(remaining.end - remaining.at).toBeCloseTo(1.5, 8);
  stale();
  advance(1.7);
  expect(cursors).toEqual(["n0", "n0-1"]);
  handle();
  expect(current.state).toBe("closed");
  expect(timers.size).toBe(0);
  expect(cursors).toEqual(["n0", "n0-1", null]);
});

test("avançar em pausa encerra a nota atravessada e não anuncia duas vezes o destino", () => {
  const p = reference(1);
  p.score.parts.length = 2;
  p.layouts.bpm = 120;
  const second = p.score.parts[1]!.measures[0]!.voices[0]!;
  second.events = [
    { kind: "rest", hidden: false, id: "aguarde", start: [0,1], duration: [1,2] },
    { ...second.events[0]!, start: [1,2], duration: [1,2] },
  ];
  const { handle, advance, cursors, device } = prepare(p);
  advance(0.5);
  handle.pause?.();
  handle.next?.();
  expect(cursors).toEqual(["n0", "n1"]);
  handle.resume?.();
  expect(device().sources).toHaveLength(1);
  advance(0.2);
  expect(cursors).toEqual(["n0", "n1"]);
  advance(1);
  expect(cursors).toEqual(["n0", "n1", null]);
});

test("no laço de pausas Avançar segue ao próximo compasso e reinicia o metrônomo", () => {
  const p = score(2);
  for (const [i, bar] of p.score.parts[0]!.measures.entries()) {
    bar.voices[0]!.events = [
      { kind: "rest", hidden: false, id: "pausa-" + i, start: [0,1], duration: [1,1] },
    ];
  }
  const order: number[] = [];
  const { handle, advance, device, cursors, timers } = prepare(p, {
    metronome: true, loop: true, onMeasure: i => order.push(i),
  });
  advance(0.2);
  const first = device();
  expect(() => handle.next?.()).not.toThrow();
  advance(0.2);
  expect(first.state).toBe("closed");
  expect(device().sources).toHaveLength(1);
  expect(order).toEqual([0,1]);
  handle.next?.();
  advance(0.2);
  expect(order).toEqual([0,1,0]);
  expect(cursors).toEqual([]);
  handle();
  expect(timers.size).toBe(0);
});

test("a retomada deixa em silêncio o golpe de bateria já encerrado", () => {
  const p = reference(1);
  p.layouts.bpm = 120;
  const { advance, handle, device, timers } = prepare(p, { light: true });
  advance(0.625);
  expect(device().sources).toHaveLength(6);
  handle.pause?.();
  handle.resume?.();
  const remaining = device().sources;
  expect(remaining).toHaveLength(5);
  for (const tone of remaining) expect(tone.end - tone.at).toBeCloseTo(1.5, 8);
  handle();
  expect(timers.size).toBe(0);
});
