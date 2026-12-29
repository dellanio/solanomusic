import { expect, test } from "vitest";
import { parseProject, type Project } from "../../src/core/archive";
import { makeTriplet } from "../../src/core/region";
import { byId } from "../../src/web/catalog";
import { defaults, edit, put, selectedPosition } from "../../src/web/edit";
import { changeMeter, createScore, resize, writeAt } from "../../src/web/music";

function measure(p: Project) {
  return p.score.parts[0]!.measures[0]!;
}

function voice(p: Project) {
  return measure(p).voices[0]!;
}

const signs = { text: "Respire", marks: ["fermata", "p"] };

test.each([60, null])("trocar a pausa no início mantém texto e sinais só no ataque, MIDI %s", (midi) => {
  const p = createScore("Estudo", "flute", 1);
  const v = voice(p);
  Object.assign(v.events[0]!, signs);
  writeAt(v, [0, 1], [1, 4], midi);
  expect(v.events[0]).toMatchObject(signs);
  expect(v.events[1]?.text).toBeUndefined();
  expect(v.events[1]?.marks).toBeUndefined();
  expect(parseProject(p)).toEqual(p);
});

test("escrever dentro de uma pausa mantém as anotações no tempo original, sem duplicá-las", () => {
  const p = createScore("Estudo", "flute", 1);
  const v = voice(p);
  Object.assign(v.events[0]!, signs);
  writeAt(v, [1, 4], [1, 4], 60);
  expect(v.events.filter((e) => e.text || e.marks?.length)).toEqual([v.events[0]]);
  expect(v.events[0]).toMatchObject(signs);
});

test("nem alongar a nota nem encurtar o compasso apagam outra pausa anotada", () => {
  const p = createScore("Estudo", "flute", 1);
  const v = voice(p);
  writeAt(v, [0, 1], [3, 4], 60);
  Object.assign(v.events[1]!, signs);
  const previous = structuredClone(p);
  expect(() => resize(v, v.events[0]!, [1, 1])).toThrow(/anota/i);
  expect(() => changeMeter(measure(p), [3, 4])).toThrow(/anota/i);
  expect(p).toEqual(previous);
});

test("uma pausa encurtada pode conservar seus sinais quando o início permanece no compasso", () => {
  const p = createScore("Estudo", "flute", 1);
  Object.assign(voice(p).events[0]!, signs);
  changeMeter(measure(p), [3, 4]);
  expect(voice(p).events[0]).toMatchObject({ ...signs, duration: [3, 4] });
  expect(parseProject(p)).toEqual(p);
});

test("um novo ataque não pode deslocar o texto de outra pausa para a direita", () => {
  const p = createScore("Estudo", "flute", 1);
  const v = voice(p);
  writeAt(v, [0, 1], [1, 4], null);
  v.events[1]!.text = "Entrada";
  const previous = structuredClone(p);
  expect(() => writeAt(v, [0, 1], [1, 2], 60)).toThrow(/anota/i);
  expect(p).toEqual(previous);
});

test("inserir, redimensionar ou reduzir o compasso não pode fragmentar uma tercina", () => {
  const p = createScore("Estudo", "flute", 1);
  writeAt(voice(p), [0, 1], [1, 4], 60);
  p.score = makeTriplet(p.score, voice(p).events[1]!.id);
  const v = voice(p);
  const previous = structuredClone(p);
  expect(() => resize(v, v.events[0]!, [1, 2])).toThrow(/tercina/i);
  expect(() => writeAt(v, [3, 8], [1, 8], 60)).toThrow(/tercina/i);
  expect(() => changeMeter(measure(p), [3, 4])).toThrow(/tercina/i);
  expect(p).toEqual(previous);
});

test.each(["modo pausa", "apagar"])(
  "escrever e apagar em uma tercina preserva o ritmo e as marcações via %s",
  (action) => {
    const p = createScore("Estudo", "flute", 1);
    p.score = makeTriplet(p.score, voice(p).events[0]!.id);
    const member = voice(p).events[1]!;
    Object.assign(member, signs);
    const pos = selectedPosition(p, member.id);
    const previous = structuredClone(p);
    const next = put(p, pos, defaults, 60);
    expect(next).toEqual(pos);
    expect(voice(p).events[1]).toMatchObject({
      ...signs,
      kind: "note",
      midi: 60,
      duration: member.duration,
      tuplet: member.tuplet,
    });
    expect(parseProject(p)).toEqual(p);
    if (action === "apagar") edit(p, next, byId.get("action-erase")!, 0, defaults);
    else put(p, next, { ...defaults, rest: true }, 60);
    expect(p).toEqual(previous);
    expect(parseProject(p)).toEqual(p);
  },
);

test("cabeças e hastes em lote são gravadas sem alterar a altura, a duração e o timbre", () => {
  const p = createScore("Estudo", "kit", 1);
  const v = voice(p);
  const ids = [writeAt(v, [0, 1], [1, 4], 63), writeAt(v, [1, 4], [1, 4], 64)];
  const selection = { ...selectedPosition(p, ids[0]!), ids };
  for (const command of ["head-X", "stem-down"]) edit(p, selection, byId.get(command)!, 0, defaults);
  const saved = voice(parseProject(p));
  for (const [i, event] of saved.events.slice(0, 2).entries())
    expect(event).toMatchObject({ head: "X", stem: "down", midi: 63 + i, duration: [1, 4] });
  for (const command of ["head-normal", "stem-auto"]) edit(p, selection, byId.get(command)!, 0, defaults);
  expect(voice(p).events.some((e) => "head" in e || "stem" in e)).toBe(false);
});
