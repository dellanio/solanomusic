import { expect, test } from "vitest";
import empty from "../fixtures/empty-44.json";
import ensemble from "../fixtures/ensemble.json";
import { parseProject, readProject, writeProject } from "../../src/core/archive";
import { apply, begin, redo, undo } from "../../src/core/history";
import { displayPitch } from "../../src/core/pitch";

test("M01 + M03 + M08: a edição completa independe de tela e de conta", async () => {
  const clarinet = ensemble.instruments[0]!;
  const initial = parseProject({
    score: { ...empty, parts: [{ ...empty.parts[0], instrumentId: clarinet.id }] },
    instruments: [clarinet], layouts: { view: "written", breaks: ["m1"] },
  });
  const edit = apply(begin(initial.score), "op1", {
    id: "note", start: [1, 2], duration: [1, 4], voiceId: "v2", midi: 60,
  });
  const back = undo(edit, "op1");
  expect(back.present).toEqual(initial.score);
  const again = redo(back, "op1");
  const erased = apply(again, "op2", { action: "erase", id: "note" });
  const hidden = apply(erased, "op3", { action: "hide", id: "note", hidden: true });
  expect(hidden.present.parts[0]!.measures[0]!.voices[1]!.events[1]).toMatchObject({
    kind: "rest", hidden: true, duration: [1, 4],
  });
  const restored = undo(undo(hidden, "op3"), "op2");
  const result = await readProject(await writeProject({ ...initial, score: restored.present }));
  if (result.status !== "ok") throw new Error(result.message);
  const { score, layouts, instruments } = result.project;
  expect(score).toEqual(edit.present);
  const events = score.parts[0]!.measures[0]!.voices[1]!.events;
  const attacks = events.filter(e => e.kind === "note");
  expect(attacks).toHaveLength(1);
  const note = attacks[0]!;
  expect(displayPitch(note.midi, instruments[0]!, layouts.view)).toBe("Ré4");
  expect(displayPitch(note.midi, instruments[0]!, "concert")).toBe("Dó4");
  expect(note.midi).toBe(60);
  expect(score.revision).toBe(1);
});

test("a cópia em trânsito mantém a revisão 18 depois da edição 19", async () => {
  const source = parseProject(ensemble);
  const pending = writeProject(source);
  source.score.revision = 19;
  source.score.title = "Ensaio revisado";
  const frozen = await readProject(await pending);
  expect(frozen).toEqual({ status: "ok", project: ensemble });
});
