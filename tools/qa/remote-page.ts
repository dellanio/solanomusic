import { parseProject, type Project } from "../../src/core/archive";
import { insert } from "../../src/core/insert";
import { CloudApi, type Write } from "../../src/web/cloud/client";
import { Sync } from "../../src/web/cloud/sync";
import { DraftStore } from "../../src/web/drafts";
import { inspect } from "./scale-project";

type Receipt = Awaited<ReturnType<CloudApi["append"]>>;
type Input = { api: string; uid: string; token: string; id: string; seed?: Receipt };
type Trace = { posted?: Write; receipt?: Receipt; sentAt: number; receivedAt: number };
let source: Project;
let session: {
  api: CloudApi; sync: Sync; project: Project; trace: Trace; base: number;
} | undefined;

export async function load() {
  source = parseProject(await (await fetch("/medium.json")).json());
}

// A cópia inicial já existe na conta fria. No perfil aquecido a mesma URL
// recebe uma gravação de preparação antes de iniciar o cronômetro.
export async function prepare(input: Input) {
  if (session || !/^http:\/\/127\.0\.0\.1:\d+$/.test(input.api))
    throw new Error("A prova exige uma API local e uma sessão livre.");
  const project = structuredClone(source);
  project.score.id = input.id;
  const api = new CloudApi(input.api, async () => input.token);
  const seed = input.seed ?? await api.append({ project, operationId: crypto.randomUUID(), base: 0 });
  if (seed.revision !== 1) throw new Error("Base de partida inesperada.");
  const trace: Trace = { sentAt: 0, receivedAt: 0 };
  const sync = new Sync(new DraftStore(input.uid, true), {
    read: api.read.bind(api),
    async append(operation) {
      trace.posted = operation;
      trace.sentAt = performance.now();
      const receipt = await api.append(operation);
      trace.receivedAt = performance.now();
      trace.receipt = receipt;
      return receipt;
    },
  });
  await sync.attach({ project, ...seed });
  const base = sync.confirmedRevision(input.id);
  if (base !== 1) throw new Error("A revisão inicial não foi vinculada.");
  session = { api, sync, project, trace, base };
}

export async function measure(manual: boolean) {
  if (!session) throw new Error("Falta preparar a sessão.");
  const { api, sync, project, trace, base } = session;
  session = undefined;
  const id = project.score.id;
  const voiceId = project.score.parts[0]!.measures[0]!.voices[0]!.id;
  let confirmedAt = 0;
  let wake: () => void = () => {};
  const done = new Promise<void>(resolve => { wake = resolve; });
  const timeout = window.setTimeout(wake, 45000);
  const unsubscribe = sync.subscribe(() => {
    const state = sync.snapshot();
    if (state.error || state.localError || state.conflict) wake();
    const revision = sync.confirmedRevision(id);
    if (!confirmedAt && revision !== undefined && revision !== base) {
      confirmedAt = performance.now();
      wake();
    }
  });
  try {
    const start = performance.now();
    const edited = { ...project, score: insert(project.score, {
      voiceId, id: "qa-entrada", start: [0,1], duration: [1,4], midi: 67,
    }) };
    const editMs = performance.now() - start;
    await sync.edit(edited, manual);
    const localMs = performance.now() - start;
    const saved = sync.snapshot();
    if (!saved.localTime || !saved.pending || saved.localError || sync.confirmedRevision(id) !== undefined)
      throw new Error("A transação local ou a transição para pendente não foi confirmada.");
    if (manual) await sync.flush();
    await done;
    const confirmed = sync.confirmedRevision(id);
    if (!trace.posted || !trace.receipt || !confirmedAt || !confirmed || sync.snapshot().error)
      throw new Error("A revisão não recebeu confirmação remota.");

    // O GET mais recente e a comparação integral ocorrem depois do recibo.
    const readStart = performance.now();
    const remote = await api.read(id);
    const readMs = performance.now() - readStart;
    const drafts = await sync.store.list();
    const draft = drafts.find(d => d.project.score.id === id);
    const expected = await inspect(parseProject(edited));
    const posted = await inspect(trace.posted.project);
    const recovered = await inspect(remote.project);
    const sameContent = expected.sha256 === posted.sha256 && expected.sha256 === recovered.sha256 &&
      remote.updated === trace.receipt.updated && expected.size.staves === 12 &&
      expected.size.measures === 120 && expected.size.events === 10000;
    const draftAck = !!draft && draft.operation === null && draft.base === confirmed &&
      (await inspect(draft.project)).sha256 === expected.sha256;
    return {
      base, sentBase: trace.posted.base, receipt: trace.receipt.revision, confirmed,
      recovered: remote.revision, sameContent, draftAck, sha256: expected.sha256, jsonBytes: expected.bytes,
      editMs, localMs, sendMs: trace.sentAt - start, receiveMs: trace.receivedAt - start,
      confirmMs: confirmedAt - start, readMs,
    };
  } finally {
    window.clearTimeout(timeout);
    unsubscribe();
    sync.dispose();
    api.dispose();
  }
}
