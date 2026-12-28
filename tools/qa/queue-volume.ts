import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { mkdirSync, writeFileSync } from "node:fs";
import { readProject, writeProject } from "../../src/core/archive";
import { Scores, pathOf, userPath, type Documents } from "../../src/api/scores";
import { parseRequest, prepareFile } from "../../src/api/jobs/contracts";
import { JobStore, artifactLimit } from "../../src/api/jobs/store";
import { medium } from "./medium";
import { specimen, type Size } from "./scale-project";

type Profile = Size | "medium";
type Row = Record<string, unknown>;
const uid = "controle";
const day = 86_400_000;

// Mesmo contrato transacional de Scores e JobStore, sem rede ou identidade
// externa. Contar acessos pelo tipo de documento, inclusive leituras ausentes.
function memory() {
  const rows = new Map<string, Row>();
  const reads = { metadata: 0, blocks: 0 };
  const read = async (path: string) => {
    reads[path.includes("/solanoChunks/") ? "blocks" : "metadata"]++;
    return structuredClone(rows.get(path));
  };
  const db: Documents = {
    read,
    async list() { throw new Error("O ensaio não deve varrer a biblioteca."); },
    async atomic(work) {
      const changes = new Map<string, Row | undefined>();
      const result = await work({
        read,
        write: (path, data) => changes.set(path, structuredClone(data)),
        remove: path => changes.set(path, undefined),
      });
      for (const [path, data] of changes)
        if (data) rows.set(path, data); else rows.delete(path);
      return result;
    },
  };
  function takeReads() {
    const value = { ...reads };
    reads.metadata = reads.blocks = 0;
    return value;
  }
  function metadata(path: string) {
    const row = rows.get(path);
    assert(row);
    return Buffer.byteLength(JSON.stringify(row), "utf8");
  }
  function payload(path: string) {
    const values: Uint8Array[] = [];
    for (let i = 0; ; i++) {
      const block = rows.get(path + "/solanoChunks/" + i);
      if (!block) break;
      assert(block.bytes instanceof Uint8Array);
      values.push(block.bytes);
    }
    assert(values.length > 0);
    const bytes = Buffer.concat(values);
    return { bytes, blocks: values.length };
  }
  return { rows, db, takeReads, metadata, payload };
}

async function measure(size: Profile) {
  const project = size === "medium" ? medium(true) : specimen(size);
  const staves = project.score.parts.length;
  const measures = project.score.parts[0]!.measures.length;
  let events = 0;
  for (const part of project.score.parts) for (const bar of part.measures)
    for (const voice of bar.voices) events += voice.events.length;

  let time = 1_800_000_000_000;
  const { rows, db, takeReads, metadata, payload } = memory();
  const scores = new Scores(db, () => time);
  const jobs = new JobStore(db, () => time);
  const scoreId = project.score.id;
  const path = pathOf(uid, scoreId);
  const revisions = [], reopened = [];
  for (const revision of [1, 2]) {
    const operationId = "controle-" + revision;
    project.score.revision = revision;
    if (revision === 2) {
      assert(project.layouts.bpm !== undefined);
      project.layouts.bpm++;
    }
    const receipt = await scores.save(uid, scoreId, { project, base: revision - 1, operationId });
    assert.equal(receipt.revision, revision);
    const repo = path + "/revisions/" + revision;
    const { bytes, blocks } = payload(repo);
    assert.equal(blocks, rows.get(repo)!.chunks);
    const metadataBytes = metadata(repo) + metadata(path + "/operations/o_" + operationId);
    revisions.push({ revision, fileBytes: bytes.byteLength, blocks, metadataBytes });
    const loaded = await scores.load(uid, scoreId, revision);
    assert.deepEqual(loaded.project, project);
    reopened.push(loaded.revision);
    time += 1000;
  }

  // Pedir r1 com r2 na cabeça da obra e conferir a cópia exata ao baixar.
  takeReads();
  const loaded = await scores.load(uid, scoreId, 1);
  const revisionReads = takeReads();
  assert.equal(loaded.project.score.revision, 1);
  const request = parseRequest({ scoreId, revisionId: 1, operationId: "copia", format: "solano" });
  const order = await jobs.enqueue(uid, request, 8, day);
  const work = await jobs.claim(uid, 120_000);
  assert(work && work.jobId === order.jobId);
  const bytes = await writeProject(loaded.project);
  assert(bytes.length <= artifactLimit);
  await jobs.finish(uid, work, [], prepareFile(request, order.jobId, { bytes }));
  const file = payload(userPath(uid) + "/exports/j_" + order.jobId);
  assert(file.bytes.equals(payload(path + "/revisions/1").bytes));
  const stateBytes = metadata(userPath(uid) + "/jobQueues/exports");
  const processingReads = takeReads();
  const download = await jobs.download(uid, order.jobId);
  const deliveryReads = takeReads();
  assert(file.bytes.equals(download.bytes));
  const opened = await readProject(download.bytes);
  assert(opened.status === "ok");
  assert.deepEqual(opened.project, loaded.project);
  time += day;
  await jobs.sweep(uid);
  const expiryReads = takeReads();
  const temporaryAfterExpiry = [...rows.keys()].filter(k => /\/(exports|jobQueues)\//.test(k)).length;
  assert.equal(temporaryAfterExpiry, 0);
  const headBytes = metadata(path);
  return {
    size, staves, measures, events, revisions, reopened, headBytes,
    scoreFileBytes: revisions.reduce((sum, r) => sum + r.fileBytes, 0),
    scoreMetadataBytes: revisions.reduce((sum, r) => sum + r.metadataBytes, headBytes),
    delivery: { revision: 1, fileBytes: file.bytes.length, blocks: file.blocks, stateBytes },
    revisionReads, processingReads, deliveryReads, expiryReads, temporaryAfterExpiry,
  };
}

export async function queueVolume(requested: Profile[] = ["small", "medium", "large"]) {
  const profiles = [];
  for (const size of requested) profiles.push(await measure(size));
  return { schema: 1, profiles };
}

export function volumeSummary(report: Awaited<ReturnType<typeof queueVolume>>) {
  return "SM59_VOLUME " + JSON.stringify(report);
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const report = await queueVolume();
  mkdirSync("build/qa", { recursive: true });
  writeFileSync("build/qa/queue-volume.json", JSON.stringify(report, null, 2) + "\n");
  console.log(volumeSummary(report));
}
