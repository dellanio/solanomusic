import { expect, test } from "vitest";
import { DraftStore } from "../../src/web/drafts";
import { createScore } from "../../src/web/music";
import { SuspendedDrafts } from "../../src/web/cloud/recovery";

test("expiração oculta o rascunho em memória até que o mesmo UID retorne", async () => {
  const hidden = new SuspendedDrafts();
  const draft = new DraftStore("A", false);
  await draft.save("tab", createScore("Aula particular", "clarinet", 1), 0);
  hidden.hold(draft, false);
  expect(hidden.take("B")).toBeUndefined();
  expect((await hidden.take("A")!.list())[0]?.project.score.title).toBe("Aula particular");
  expect(hidden.take("A")).toBeUndefined();
  hidden.hold(draft, true);
  expect(hidden.take("A")).toBeUndefined();
});
