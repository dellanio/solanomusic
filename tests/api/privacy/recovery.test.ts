import { expect, test, vi } from "vitest";
import { writeProject } from "../../../src/core/archive";
import { createScore } from "../../../src/web/music";
import { describeBackup, restoreBackup } from "../../../tools/qa/recovery";

type Entry = { revision: number; name?: string; restoredFrom?: number };
type Describe = (id: string, files: Uint8Array[], entries?: Entry[]) => Promise<{
  version: number; head: number; revisions: Entry[];
}>;

test("o manifesto distingue uma seleção esparsa legítima de uma cópia incompleta", async () => {
  const piece = createScore("Original", "flute", 1);
  const id = piece.score.id;
  const start = await writeProject(piece);
  piece.score.title = "Retomada";
  const latest = await writeProject(piece);
  const files = [start, latest];
  const keep = [{ revision: 3, name: "Leitura coletiva" }, { revision: 18, restoredFrom: 3 }];
  const describe = describeBackup as Describe;
  const manifest = await describe(id, files, keep);
  expect(manifest).toMatchObject({ version: 2, head: 18, revisions: keep });
  const save = vi.fn(async () => undefined);
  await restoreBackup(manifest, files, save);
  expect(save).toHaveBeenNthCalledWith(1, expect.any(Object), 3, keep[0]);
  expect(save).toHaveBeenNthCalledWith(2, piece, 18, keep[1]);
  save.mockClear();
  await expect(restoreBackup(manifest, [start], save)).rejects.toThrow();
  await expect(restoreBackup({ ...manifest, head: 19 }, files, save)).rejects.toThrow();
  await expect(restoreBackup({ ...manifest, revisions: manifest.revisions.slice(1) }, [latest], save)).rejects.toThrow();
  await expect(restoreBackup({ ...manifest, revisions: [...manifest.revisions].reverse() }, files, save)).rejects.toThrow();
  await expect(restoreBackup(manifest, [latest, start], save)).rejects.toThrow();
  expect(save).not.toHaveBeenCalled();
  await expect(describe(id, files, [{ revision: 3 }, { revision: 3 }])).rejects.toThrow();
  const old = await describeBackup(id, files);
  expect(old.version).toBe(1);
  await restoreBackup(old, files, save);
  expect(save).toHaveBeenNthCalledWith(2, piece, 2);
});
