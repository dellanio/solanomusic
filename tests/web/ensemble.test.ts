import { expect, test } from "vitest";
import { createScore, writeAt } from "../../src/web/music";
import { parseProject, readProject, writeProject } from "../../src/core/archive";
import type { Project } from "../../src/core/archive";

test("SM-36 o dueto compartilha tempos e preserva alturas reais, vozes e IDs na cópia", async () => {
  const p = createScore("Dueto", ["flute", "clarinet"]);
  expect(p.score.parts.map(part => part.instrumentId)).toEqual(["flute", "clarinet"]);
  expect(p.instruments.map(i => i.writtenOffset)).toEqual([0, 2]);
  const [flute, clarinet] = p.score.parts;
  expect(flute!.measures).toHaveLength(8);
  expect(clarinet!.measures).toHaveLength(8);
  writeAt(clarinet!.measures[0]!.voices[0]!, [1, 2], [1, 4], 60);
  expect(flute!.measures[0]!.voices[0]!.events[0]!.kind).toBe("rest");
  expect(await readProject(await writeProject(p))).toEqual({ status: "ok", project: p });
  clarinet!.measures.pop();
  expect(() => parseProject(p)).toThrow(/grade|compasso/);
});

test("SM-36 o conjunto tem seis partes e sete pautas, sem copiar o piano como outro músico", () => {
  const p = createScore("Conjunto", ["clarinet","alto","flute","piano","voice","kit"], 2);
  expect(p.score.parts).toHaveLength(6);
  const piano = p.score.parts[3]!;
  expect(piano.staves).toHaveLength(1);
  expect(piano.staves![0]!.measures[0]!.clef).toBe("bass");
  expect(parseProject(p)).toEqual(p);
  piano.staves![0]!.measures[0]!.id = piano.measures[0]!.id;
  expect(() => parseProject(p)).toThrow(/repetido/);
});

test("SM-36 aceita o projeto mínimo da versão 0.3 e duas flautas com o mesmo perfil", async () => {
  const p: Project = createScore("Solo", "flute");
  p.instruments = [{id:"flute", name:"Flauta", writtenOffset:0}];
  expect(await readProject(await writeProject(p))).toEqual({status:"ok",project:p});
  const pair = createScore("Duas flautas", ["flute","flute"]);
  expect(parseProject(pair).score.parts).toHaveLength(2);
  expect(pair.instruments).toHaveLength(1);
});
