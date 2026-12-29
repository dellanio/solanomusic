import { IDBFactory, IDBObjectStore } from "fake-indexeddb";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ApiFailure, type Write } from "../../../src/web/cloud/client";
import { Sync } from "../../../src/web/cloud/sync";
import { DraftStore } from "../../../src/web/drafts";
import { createScore } from "../../../src/web/music";

beforeEach(() => { vi.stubGlobal("indexedDB", new IDBFactory()); });
afterEach(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });

function connection() {
  const network = { onLine: true };
  vi.stubGlobal("navigator", network);
  const writes: Write[] = [];
  let loseReceipt = false;
  const api = {
    read: vi.fn(),
    async append(write: Write) {
      writes.push(write);
      if (!network.onLine || loseReceipt) throw new ApiFailure(0);
      return { revision: write.base + 1, updated: 42 };
    },
  };
  const store = () => new DraftStore("controle", true);
  return {
    writes, network, store, create: () => new Sync(store(), api),
    lose(value: boolean) { loseReceipt = value; },
  };
}

test("I02 só a última edição sem rede chega à conta, inclusive após duas reaberturas", async () => {
  const control = connection();
  const sync = control.create();
  const project = createScore("Na conta", "flute", 1);
  await sync.attach({ project, revision: 1, updated: 40 });
  control.network.onLine = false;
  project.score.title = "Intermediária";
  await sync.edit(project);
  await sync.flush();
  const id = (await sync.store.list())[0]!.copyId;
  sync.dispose();

  const disconnected = control.create();
  const draft = await disconnected.resume(id);
  draft.score.title = "Última edição";
  await disconnected.edit(draft);
  await disconnected.flush();
  expect(disconnected.snapshot()).toMatchObject({ pending: true, base: 1 });
  disconnected.dispose();
  const online = control.create();
  try {
    const saved = await online.resume(id);
    expect(saved.score.title).toBe("Última edição");
    control.network.onLine = true;
    await online.flush();
    expect(control.writes).toMatchObject([{ base: 1, project: { score: { title: "Última edição" } } }]);
    expect(online.snapshot()).toMatchObject({ pending: false, base: 2 });
    expect((await control.store().get(id))?.operation).toBeNull();
  } finally { online.dispose(); }
});

test("I02 uma gravação já tentada mantém o pedido e os bytes após perder o recibo e reabrir", async () => {
  const control = connection();
  const sync = control.create();
  control.lose(true);
  const project = createScore("Já enviada", "flute", 1);
  await sync.edit(project);
  await sync.flush();
  const sent = structuredClone(control.writes[0]!);
  const id = (await sync.store.list())[0]!.copyId;
  sync.dispose();
  control.network.onLine = false;
  const reopened = control.create();
  try {
    const draft = await reopened.resume(id);
    draft.score.title = "Posterior ao envio";
    await reopened.edit(draft);
    control.network.onLine = true;
    control.lose(false);
    await reopened.flush();
    expect(control.writes).toHaveLength(3);
    expect(control.writes[1]).toEqual(sent);
    expect(control.writes[2]?.operationId).not.toBe(sent.operationId);
    expect(control.writes[2]).toMatchObject({ base: 1, project: { score: { title: "Posterior ao envio" } } });
    expect(reopened.snapshot()).toMatchObject({ pending: false, base: 2 });
  } finally { reopened.dispose(); }
});

test("I02 edições reunidas antes do primeiro envio geram uma única revisão", async () => {
  const control = connection();
  const sync = control.create();
  try {
    const project = createScore("Primeira", "flute", 1);
    await sync.edit(project);
    project.score.title = "Segunda";
    await sync.edit(project);
    await sync.flush();
    expect(control.writes).toMatchObject([{ base: 0, project: { score: { title: "Segunda" } } }]);
    expect(sync.snapshot()).toMatchObject({ pending: false, base: 1 });
  } finally { sync.dispose(); }
});

test("I02 pedidos antigos sem indicador de envio permanecem congelados ao atualizar o editor", async () => {
  const control = connection();
  const put = IDBObjectStore.prototype.put;
  vi.spyOn(IDBObjectStore.prototype, "put").mockImplementationOnce(function (this: IDBObjectStore, value) {
    const { operationId, base, project } = value.operation;
    return put.call(this, { ...value, operation: { operationId, base, project } });
  });
  const project = createScore("Pedido anterior", "flute", 1);
  const original = await control.store().save("antigo", project, 3);
  const sync = control.create();
  try {
    const resumed = await sync.resume("antigo");
    resumed.score.title = "Nova edição";
    await sync.edit(resumed);
    await sync.flush();
    expect(control.writes).toMatchObject([
      { base: 3, operationId: original.operation!.operationId, project: { score: { title: "Pedido anterior" } } },
      { base: 4, project: { score: { title: "Nova edição" } } },
    ]);
  } finally { sync.dispose(); }
});

test("I02 uma transação interrompida antes do envio impede postar um rascunho ainda mutável", async () => {
  const control = connection();
  const sync = control.create();
  try {
    const project = createScore("Primeira", "flute", 1);
    await sync.edit(project);
    const put = IDBObjectStore.prototype.put;
    vi.spyOn(IDBObjectStore.prototype, "put").mockImplementationOnce(function (this: IDBObjectStore, value) {
      const request = put.call(this, value);
      request.addEventListener("success", () => this.transaction.abort());
      return request;
    });
    await sync.flush();
    expect(control.writes).toEqual([]);
    expect(sync.snapshot()).toMatchObject({ pending: true, base: 0 });
    project.score.title = "Última";
    await sync.edit(project);
    await sync.flush();
    expect(control.writes).toMatchObject([{ base: 0, project: { score: { title: "Última" } } }]);
    expect(sync.snapshot()).toMatchObject({ pending: false, base: 1 });
  } finally { sync.dispose(); }
});

test.each([false, true])("I03 limpar cópias confirmadas não adota a edição de outra aba · envio tentado %s",
  async attempted => {
    const control = connection();
    const first = control.create();
    const second = control.create();
    try {
      const project = createScore("Partitura inicial", "flute", 1);
      await first.attach({ project, revision: 3, updated: 40 });
      const key = (await first.store.list())[0]!.copyId;
      const other = await second.resume(key);
      other.score.title = "Edição na segunda aba";
      await second.edit(other);
      if (attempted) {
        control.lose(true);
        await second.flush();
        control.lose(false);
      }
      control.network.onLine = false;
      const pending = await control.store().get(key);
      expect(pending?.operation).toBeTruthy();

      expect(await first.forgetConfirmed(attempted ? project.score.id : undefined)).toBe(0);
      project.score.title = "Edição na primeira aba";
      await first.edit(project);
      await first.flush();

      expect(await control.store().get(key)).toEqual(pending);
      const rows = await control.store().list();
      expect(rows).toHaveLength(2);
      expect(rows.find(row => row.copyId !== key)).toMatchObject({
        base: 3, project, operation: { base: 3, project, queued: true },
      });
      expect(first.snapshot()).toMatchObject({ pending: true, localError: false });
      expect(control.writes).toHaveLength(attempted ? 1 : 0);
      control.network.onLine = true;
      await second.flush();
      expect(control.writes.at(-1)).toMatchObject({
        operationId: pending!.operation!.operationId, project: other, base: 3,
      });
      expect(second.snapshot()).toMatchObject({ pending: false, base: 4 });
      expect(first.snapshot()).toMatchObject({ pending: true, base: 3 });
    } finally {
      first.dispose();
      second.dispose();
    }
  },
);
