import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { isDeepStrictEqual } from "node:util";
import { FieldValue, type Firestore } from "firebase-admin/firestore";
import { expect } from "vitest";
import { chunkBytes, pathOf, revisionStructureHash, userPath } from "../../src/api/scores";
import { readProject, type Project } from "../../src/core/archive";
import { cardFor } from "../../src/core/library";
import { createScore } from "../../src/web/music";
import { checkEnvironment, describeBackup, restoreBackup, type Selection } from "../../tools/qa/recovery";
import { specimen } from "../../tools/qa/scale-project";

type User = { idToken: string; localId: string };
type Context = {
  db: Firestore;
  users: [User, User];
  stage: string;
  folder: string;
  clock: { now: number };
  call(path: string, body?: unknown, user?: User): Promise<Response>;
  mark(step: string): Promise<void>;
};

const slots = ["A", "B"] as const;
type Slot = typeof slots[number];
const id = "historico-esparso";
const url = "/scores/" + id;
const keep = [1, 3, 4];
const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const document = (user: User, n: number) => pathOf(user.localId, id) + "/revisions/" + n;
const block = (user: User, job: string) => userPath(user.localId) + "/exports/j_" + job + "/solanoChunks/";
const file = (dir: string, slot: Slot, n: number) => join(dir, slot + "." + n + ".solano");
const manifestFile = (dir: string, slot: Slot) => join(dir, slot + ".manifest.json");
const privateOptions = { mode: 0o600, flag: "wx" };
const equal = (a: unknown, b: unknown) =>
  isDeepStrictEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)));

async function exportCopy(ctx: Context, user: User, revisionId: number, operationId: string) {
  const other = ctx.users.find(person => person !== user)!;
  const response = await ctx.call("/exports", { scoreId: id, format: "solano", revisionId, operationId }, user);
  expect(response.status).toBe(202);
  const job: string = (await response.json()).jobId;
  const address = "/jobs/" + job;
  await expect.poll(async () => (await (await ctx.call(address, undefined, user)).json()).status,
    { timeout: 20_000 }).toBe("ready");
  expect((await ctx.call(address + "/download", undefined, other)).status).toBe(404);
  const download = await ctx.call(address + "/download", undefined, user);
  expect(download.status).toBe(200);
  return { job, address, bytes: Buffer.from(await download.arrayBuffer()) };
}

async function source(ctx: Context) {
  const { folder, call, db } = ctx;
  const large = specimen("large");
  large.score.parts = large.score.parts.slice(0, 4);
  large.score.id = id;
  const jobs: { user: User; job: string }[] = [];
  for (const [index, slot] of slots.entries()) {
    const user = ctx.users[index]!;
    const first = createScore("Mesmo título", "flute", 2);
    first.score.id = id;
    first.layouts.composer = "Autoria sintética " + slot;
    large.score.title = first.score.title;
    large.layouts.composer = first.layouts.composer;
    for (const [base, project] of [first, first, large].entries()) {
      const data = { project, base, operationId: "gravar-" + base };
      expect((await call(url + "/revisions", data, user)).status).toBe(200);
    }
    await db.doc(document(user, 1)).update({
      archiveSha256: FieldValue.delete(), structureHash: FieldValue.delete(),
      ...(slot === "B" ? { operationId: FieldValue.delete() } : {}),
    });
    const label = { base: 3, revision: 1, previous: "", label: "Marco " + slot };
    expect((await call(url + "/name", label, user)).status).toBe(200);
    const restore = { base: 3, from: 1, operationId: "repor" };
    expect((await call(url + "/restore", restore, user)).status).toBe(200);
    expect((await call(url + "/checkpoint", { base: 4 }, user)).status).toBe(200);
    const rows = (await (await call(url + "/revisions", undefined, user)).json()).revisions as
      (Selection & { title: string })[];
    const selected = rows.filter(row => keep.includes(row.revision)).reverse().map(({ title, ...data }) => data);
    expect(selected).toMatchObject([
      { revision: 1, name: label.label }, { revision: 3, checkpoint: "restore" },
      { revision: 4, checkpoint: "import", restoredFrom: 1 },
    ]);
    const files: Buffer[] = [];
    for (const n of keep) {
      const { job, bytes } = await exportCopy(ctx, user, n, "lote-" + n);
      jobs.push({ user, job });
      const entry = (await db.doc(document(user, n)).get()).data()!;
      if (n === 1) expect(entry.archiveSha256).toBeUndefined();
      else expect(entry.archiveSha256).toBe(sha(bytes));
      if (n === 3) expect(bytes.length).toBeGreaterThan(chunkBytes);
      const copy = await readProject(bytes);
      expect(copy.status === "ok" && equal(copy.project, n === 3 ? large : first)).toBe(true);
      files.push(bytes);
      await writeFile(file(folder, slot, n), bytes, privateOptions);
    }
    const manifest = await describeBackup(id, files, selected);
    await writeFile(manifestFile(folder, slot), JSON.stringify(manifest), privateOptions);
  }

  // Ainda na origem, sem resumo do arquivo. Em A há vínculo direto com a operação.
  // Em B, o Firestore só pode localizar o recibo de r1 pelo número no caminho de B.
  for (const user of ctx.users) {
    const other = ctx.users.find(candidate => candidate !== user)!;
    const target = db.doc(document(user, 1) + "/solanoChunks/0");
    const original = (await target.get()).data()!.bytes;
    const foreign = (await db.doc(document(other, 1) + "/solanoChunks/0").get()).data()!.bytes;
    expect(Buffer.from(original).equals(foreign)).toBe(false);
    await target.update({ bytes: foreign });
    try {
      const damaged = await call(url + "/revisions/1", undefined, user);
      expect(damaged.status).toBe(500);
      expect(await damaged.json()).toMatchObject({ code: "revision_damaged", revision: 1 });
      const attempt = await call(url + "/restore", { base: 4, from: 1, operationId: "invalida" }, user);
      expect(attempt.status).toBe(500);
      expect((await db.doc(document(user, 5)).get()).exists).toBe(false);
      expect((await call(url + "/revisions/1", undefined, other)).status).toBe(200);
    } finally {
      await target.update({ bytes: original });
    }
    expect((await call(url + "/revisions/1", undefined, user)).status).toBe(200);
  }

  // O prazo da fila não determina a vida útil da revisão ou do arquivo local.
  ctx.clock.now += 86_400_001;
  for (const { job, user } of jobs) {
    expect((await call("/jobs/" + job + "/download", undefined, user)).status).toBe(404);
    expect((await db.collection(block(user, job).slice(0, -1)).get()).empty).toBe(true);
    expect((await call(url + "/revisions/1", undefined, user)).status).toBe(200);
  }
}

type Lot = { manifest: unknown; files: Buffer[] };
async function readLot(dir: string, slot: Slot): Promise<Lot> {
  const manifest: unknown = JSON.parse(await readFile(manifestFile(dir, slot), "utf8"));
  return { manifest, files: await Promise.all(keep.map(n => readFile(file(dir, slot, n)))) };
}

// Só esta pequena prova esparsa escreve diretamente no emulador vazio.
// Uma revisão 3 não deve virar 2 quando a revisão 2 ficou fora da seleção.
async function publish(ctx: Context, user: User, lot: Lot, abort = false) {
  if (checkEnvironment(process.env).stage !== "target") throw new Error("Destino de ensaio obrigatório.");
  const slot = slots[ctx.users.indexOf(user)];
  const reference = slot && process.env["SOLANO_REFERENCE_" + slot];
  if (!reference) throw new Error("Referência independente ausente.");
  const root = userPath(user.localId);
  const path = pathOf(user.localId, id);
  const staged: { project: Project; origin: Selection; bytes: Buffer }[] = [];
  const projects = await restoreBackup(lot.manifest, lot.files, async (project, n, origin) => {
    if (project.score.id !== id || !origin || origin.updated === undefined || n !== keep[staged.length])
      throw new Error("Seleção inesperada.");
    staged.push({ project, origin, bytes: lot.files[staged.length]! });
  }, reference);
  expect(staged.length).toBe(keep.length);
  await ctx.db.runTransaction(async tx => {
    const owner = await tx.get(ctx.db.doc(root));
    const active = await tx.get(ctx.db.doc(path));
    const queue = await tx.get(ctx.db.doc(root + "/jobQueues/exports"));
    const versions = await tx.get(ctx.db.collection(path + "/revisions").limit(1));
    if ((owner.exists && owner.get("closing")) || active.exists || queue.exists || !versions.empty)
      throw new Error("Destino ocupado.");
    for (const { project, bytes, origin } of staged) {
      const repo = document(user, origin.revision);
      const chunks = Math.ceil(bytes.length / chunkBytes);
      const row = { ...origin, title: project.score.title };
      tx.create(ctx.db.doc(repo), {
        ...row, chunks, archiveSha256: sha(bytes), structureHash: revisionStructureHash(project),
      });
      for (let i = 0; i < chunks; i++) {
        tx.create(ctx.db.doc(repo + "/solanoChunks/" + i), {
          bytes: bytes.subarray(i * chunkBytes, (i + 1) * chunkBytes),
        });
      }
      if (abort && origin.revision === 3) throw new Error("Interrupção controlada.");
      if (origin.revision === keep.at(-1))
        tx.create(ctx.db.doc(path), { ...row, id, card: cardFor(project) });
    }
  });
  return projects;
}

async function target(ctx: Context) {
  const { db, call, folder } = ctx;
  const [a, b] = ctx.users;
  const [left, right] = await Promise.all([readLot(folder, "A"), readLot(folder, "B")]);
  await expect(publish(ctx, a, right)).rejects.toThrow(/referência/i);
  await expect(publish(ctx, b, left)).rejects.toThrow(/referência/i);
  await expect(publish(ctx, a, left, true)).rejects.toThrow(/interrupção/i);
  expect((await db.doc(document(a, 1)).get()).exists).toBe(false);
  expect((await db.doc(document(a, 1) + "/solanoChunks/0").get()).exists).toBe(false);

  expect((await db.doc(document(a, 3) + "/solanoChunks/1").get()).exists).toBe(false);
  for (const [user, lot] of [[a, left], [b, right]] as const) {
    expect((await call(url, undefined, user)).status).toBe(404);
    const projects = await publish(ctx, user, lot);
    await expect(publish(ctx, user, lot)).rejects.toThrow(/ocupado/);
    const rows = (await (await call(url + "/revisions", undefined, user)).json()).revisions as Selection[];
    expect(rows.map(row => row.revision)).toEqual([4, 3, 1]);
    const originals = (lot.manifest as { revisions: (Selection & { size: number; sha256: string })[] }).revisions;
    expect(rows).toMatchObject(originals.map(({ size, sha256, ...row }) => row).reverse());
    expect((await call(url + "/revisions/2", undefined, user)).status).toBe(404);
    for (const [index, n] of keep.entries()) {
      const data = await (await call(url + "/revisions/" + n, undefined, user)).json();
      expect(equal(data.project, projects[index])).toBe(true);
      const metadata = (await db.doc(document(user, n)).get()).data()!;
      expect(metadata.archiveSha256).toBe(sha(lot.files[index]!));
      expect(metadata.structureHash).toBe(revisionStructureHash(projects[index]!));
    }
    const request = { base: 4, from: 3, operationId: "restaurar-esparsa" };
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await call(url + "/restore", request, user);
      expect(await response.json()).toMatchObject({ revision: 5, restoredFrom: 3 });
    }
    expect(equal((await (await call(url, undefined, user)).json()).project, projects[1])).toBe(true);
  }

  await ctx.mark("replicas");
  const original = await exportCopy(ctx, a, 3, "lote-3");
  const separate = await exportCopy(ctx, b, 3, "lote-3");
  expect(original.bytes.equals(left.files[1]!)).toBe(true);
  expect(separate.bytes.equals(right.files[1]!)).toBe(true);
  // Perda de um bloco da entrega temporária, depois de o servidor anunciar que estava pronta.
  const temp = block(a, original.job);
  await db.doc(temp + "1").delete();
  expect((await call(original.address + "/download", undefined, a)).status).toBe(404);
  expect((await (await call(original.address, undefined, a)).json()).status).toBe("failed");
  expect((await db.collection(temp.slice(0, -1)).get()).empty).toBe(true);
  const again = await exportCopy(ctx, a, 3, "nova-copia");
  expect(again.bytes.equals(original.bytes)).toBe(true);

  // Mesmo título, ID e arquivo válido. Somente o resumo da versão da conta
  // distingue uma substituição integral dos blocos pelos da outra identidade.
  const one = db.doc(document(a, 1) + "/solanoChunks/0");
  await one.update({ bytes: right.files[0]! });
  const damaged = await call(url + "/revisions/1", undefined, a);
  expect(damaged.status).toBe(500);
  expect(await damaged.json()).toMatchObject({ code: "revision_damaged", revision: 1 });
  const denied = await call("/exports", { scoreId: id, format: "solano", revisionId: 1, operationId: "falha" }, a);
  expect(denied.status).toBe(500);
  await one.update({ bytes: left.files[0]! });
  expect((await call(url + "/revisions/1", undefined, a)).status).toBe(200);

  await ctx.mark("descarte");
  const trash = await call(url + "/trash", { base: 5, operationId: "mover" }, a);
  expect(trash.status).toBe(200);
  expect((await call(again.address + "/download", undefined, a)).status).toBe(404);
  expect((await db.doc(block(a, again.job) + "0").get()).exists).toBe(false);
  const discard = { base: 5, confirm: "EXCLUIR", trashId: (await trash.json()).trashId };
  expect((await call(url + "/discard", discard, a)).status).toBe(200);
  const gone = async (user: User) => {
    expect((await db.doc(pathOf(user.localId, id)).get()).exists).toBe(false);
    for (const n of [...keep, 5]) {
      expect((await db.doc(document(user, n)).get()).exists).toBe(false);
      expect((await db.collection(document(user, n) + "/solanoChunks").get()).empty).toBe(true);
    }
  };
  await gone(a);
  const remaining = await call(separate.address + "/download", undefined, b);
  expect(remaining.status).toBe(200);
  expect(Buffer.from(await remaining.arrayBuffer()).equals(right.files[1]!)).toBe(true);
  expect((await call("/account/close", { confirm: "ENCERRAR" }, b)).status).toBe(200);
  await gone(b);
  expect((await db.doc(userPath(b.localId) + "/jobQueues/exports").get()).exists).toBe(false);
  expect((await db.collection(block(b, separate.job).slice(0, -1)).get()).empty).toBe(true);
  expect((await call(separate.address + "/download", undefined, b)).status).toBe(401);
  expect((await call("/scores/ensaio-isolado", undefined, a)).status).toBe(200);
}

export async function operationalRecovery(ctx: Context) {
  const { stage } = checkEnvironment(process.env);
  expect(stage).toBe(ctx.stage);
  expect(ctx.users[0].localId).not.toBe(ctx.users[1].localId);
  await ctx.mark(stage === "source" ? "selecao" : "transferencia");
  if (stage === "source") await source(ctx);
  else await target(ctx);
}
