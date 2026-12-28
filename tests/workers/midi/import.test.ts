import { expect, test } from "vitest";
import { parseProject, readProject, type Project } from "../../../src/core/archive";
import { midiBytes } from "../../../src/web/playback";
import ensemble from "../../fixtures/ensemble.json";
import { example, messages } from "../../core/play/sample";

type Preview = {
  project: Project;
  tracks: { name: string; notes: number; channels: number[] }[];
  report: { warnings: string[]; losses: string[] };
  alternatives: { grid: number; changed: number; errorTicks: number }[];
};

// Antes do leitor especializado, o aplicativo só dispõe da abertura nativa.
const readers = import.meta.glob<{ readMidi: (data: Uint8Array, grid: number) => Preview }>(
  "../../../src/**/import/midi.ts",
);
async function preview(data: Uint8Array, grid = 16): Promise<Preview> {
  const load = Object.values(readers)[0];
  if (load) return (await load()).readMidi(data, grid);
  return await readProject(data) as unknown as Preview;
}

function file(...body: number[]) {
  return Uint8Array.from([
    77, 84, 104, 100, 0, 0, 0, 6, 0, 0, 0, 1, 1, 224,
    77, 84, 114, 107, 0, 0, 0, body.length + 4, ...body, 0, 255, 47, 0,
  ]);
}

function triplet() {
  return file(
    0, 255, 3, 5, 80, 117, 108, 115, 111, // "Pulso"
    0, 255, 81, 3, 7, 161, 32,
    0, 192, 71,
    0, 144, 60, 77,
    129, 32, 60, 0, 0, 62, 77,
    129, 32, 62, 0, 0, 64, 77,
    129, 32, 64, 0,
    0, 153, 38, 91, 131, 96, 137, 38, 0,
  );
}

test("SMF 0 separa canais, entende running status e compara grades sem tocar no original", async () => {
  const data = triplet();
  const result = preview(data, 12);
  await expect(result).resolves.toMatchObject({
    format: "midi", version: "0", ppq: 480, grid: 12,
    tracks: [{ name: "Pulso", notes: 4, channels: [1, 10], percussion: true }],
    report: { source: { notes: 4, percussion: 1 }, result: { notes: 4, percussion: 1 } },
  });
  const { project, alternatives } = await result;
  expect(data).toEqual(triplet());
  expect(alternatives.map(a => a.grid)).toEqual([8, 12, 16, 24, 32]);
  expect(alternatives.find(a => a.grid === 12)).toMatchObject({ changed: 0, errorTicks: 0 });
  expect(alternatives.find(a => a.grid === 16)).toMatchObject({ changed: 3, errorTicks: 160 });
  expect(project.score.parts).toHaveLength(2);
  expect(project.instruments[0]).toMatchObject({ program: 71 });
  expect(project.instruments[1]).toMatchObject({ percussion: true });
  const events = project.score.parts[0]!.measures[0]!.voices[0]!.events.slice(0, 3);
  expect(events.map(e => e.duration)).toEqual([[1, 12], [1, 12], [1, 12]]);
  expect(events[0]!.tuplet).toBeTruthy();
  expect(new Set(events.map(e => e.tuplet)).size).toBe(1);
  const playback = messages(midiBytes(parseProject(project))).flat();
  expect(playback.filter(e => e.status === 144).map(e => [e.tick, ...e.data])).toEqual([
    [0, 60, 77], [320, 62, 77], [640, 64, 77],
  ]);
  expect(playback.find(e => e.status === 153)).toMatchObject({ tick: 960, data: [38, 91] });
});

test("SMF 1 preserva regência, nomes, seis instrumentos e alturas reais", async () => {
  const data = midiBytes(parseProject(ensemble));
  const result = preview(data);
  await expect(result).resolves.toMatchObject({ version: "1", ppq: 960, report: { source: { notes: 6 } } });
  const { project, tracks } = await result;
  expect(tracks).toHaveLength(7);
  expect(tracks[1]).toMatchObject({ name: "Clarinete em Si♭", channels: [1], notes: 1 });
  expect(tracks[6]).toMatchObject({ channels: [10], percussion: true });
  expect(project.score.parts).toHaveLength(6);
  expect(project.score.parts[0]!.measures[0]!.voices[0]!.events[0]).toMatchObject({ midi: 60 });
  expect(project.layouts.bpm).toBe(96);
  expect(parseProject(project)).toEqual(project);
});

test("preserva fórmula, mudança de andamento, programa e dinâmica na volta ao MIDI", async () => {
  const { p, measures: m } = example(2);
  p.layouts.bpm = 120;
  Object.assign(m[1]!, { bpm: 60, meter: [3, 4] });
  Object.assign(m[1]!.voices[0]!.events[0]!, { duration: [3, 4], marks: ["ff", "program:72"] });
  const bytes = midiBytes(p);
  const result = preview(bytes);
  await expect(result).resolves.toMatchObject({ project: { layouts: { bpm: 120 } } });
  const back = messages(midiBytes(parseProject((await result).project)));
  for (const [i, track] of messages(bytes).entries()) {
    expect(back[i]!.filter(e => e.type !== 3)).toEqual(track.filter(e => e.type !== 3));
  }
});

test("divide nota longa na barra, preserva as sobreposições e não cria novo ataque", async () => {
  const data = file(0, 144, 60, 77, 131, 96, 64, 77, 131, 96, 64, 0, 139, 32, 60, 0);
  const result = preview(data);
  await expect(result).resolves.toMatchObject({ report: { source: { notes: 2 } } });
  const { project } = await result;
  const bars = project.score.parts[0]!.measures;
  expect(bars).toHaveLength(2);
  expect(bars[0]!.voices).toHaveLength(2);
  expect(bars[0]!.voices[0]!.events[0]!.marks).toContain("tie");
  const events = messages(midiBytes(parseProject(project)))[1]!;
  expect(events.filter(e => e.status >> 4 === 9).map(e => [e.tick, e.data[0]])).toEqual([[0, 60], [960, 64]]);
  expect(events.filter(e => e.status >> 4 === 8).map(e => [e.tick, e.data[0]])).toEqual([[1920, 64], [4800, 60]]);
});

test("quantização não exata avisa quais compassos revisar", async () => {
  const result = preview(triplet(), 16);
  await expect(result).resolves.toMatchObject({ grid: 16 });
  expect((await result).report.warnings.join(" ")).toMatch(/compasso.?.*1/i);
});

test("limita a expansão de uma pausa que criaria milhares de compassos", async () => {
  const data = file(255, 255, 255, 127, 144, 60, 77, 0, 128, 60, 0);
  await expect(preview(data)).rejects.toMatchObject({ status: 413 });
});

test.each([
  ["cabeçalho truncado", triplet().slice(0, 10)],
  ["faixa truncada", triplet().slice(0, -1)],
  ["dado sem status", file(0, 60, 77)],
  ["delta excessivo", file(255, 255, 255, 255, 0, 144, 60, 77)],
  ["nota sem fim", file(0, 144, 60, 77)],
  ["liberação órfã", file(0, 128, 60, 0)],
] as const)("recusa %s antes da conversão", async (_, data) => {
  await expect(preview(data)).rejects.toMatchObject({ status: 422 });
});
