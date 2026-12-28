import { readFileSync } from "node:fs";
import { afterEach, expect, test, vi } from "vitest";
import { fetchFile } from "./licenca-fontes.mjs";
import { labels } from "./fontkit-labels.mjs";

const data = readFileSync("node_modules/@breezystack/lamejs/LICENSE");
const object = "e456b65d30e5df56ba66cef91716bdc35085463e";
afterEach(() => vi.unstubAllGlobals());

function sample(...steps: (number | Error | Response)[]) {
  const delays: number[] = [];
  const remote = vi.fn(async () => {
    const step = steps.shift();
    if (step instanceof Error) throw step;
    if (typeof step === "number") return new Response(null, { status: step });
    return step ?? new Response(data);
  });
  vi.stubGlobal("fetch", remote);
  return { delays, remote, read: () => fetchFile("lamejs", "LICENSE", async (ms: number) => { delays.push(ms); }) };
}

test("SM-61 um 503 persistente tenta o mesmo objeto Git público sem credenciais", async () => {
  const { read, remote, delays } = sample(503,503,503);
  expect(await read()).toEqual(data);
  expect(delays).toEqual([1000,2000,4000]);
  const last = remote.mock.calls.at(-1)!;
  expect(last[0]).toBe("https://api.github.com/repos/gideonstele/lamejs/git/blobs/" + object);
  expect(last[1]).toMatchObject({ credentials: "omit", redirect: "error",
    headers: { Accept: "application/vnd.github.raw+json" } });
});

test("a coleta limita as tentativas inclusive no timeout da leitura e no 5xx", async () => {
  const timeout = new DOMException("demorou", "TimeoutError");
  const partial = new Response(new ReadableStream({ start(c) { c.error(timeout); } }));
  const task = sample(500,timeout,partial,599,502);
  await expect(task.read()).rejects.toThrow(/502/);
  expect(task.remote).toHaveBeenCalledTimes(5);
  expect(task.delays).toEqual([1000,2000,4000,8000]);
});

test("429 respeita Retry-After e recusa espera fora do orçamento sem adiantar o pedido", async () => {
  const limit = (seconds: number) => new Response(null, {
    status: 429, headers: { "Retry-After": String(seconds) },
  });
  const good = sample(limit(7),503);
  expect(await good.read()).toEqual(data);
  expect(good.delays).toEqual([7000,2000]);
  const expensive = sample(limit(3600));
  await expect(expensive.read()).rejects.toThrow(/429/);
  expect(expensive.remote).toHaveBeenCalledTimes(1);
  expect(expensive.delays).toEqual([]);
});

test("qualquer divergência do objeto ou erro permanente encerra a coleta imediatamente", async () => {
  const changed = () => new Response(Buffer.concat([data,Buffer.of(10)]));
  const direct = sample(changed());
  await expect(direct.read()).rejects.toThrow(/diferente/);
  expect(direct.remote).toHaveBeenCalledTimes(1);
  const fallback = sample(503,503,503,changed());
  await expect(fallback.read()).rejects.toThrow(/diferente/);
  expect(fallback.remote).toHaveBeenCalledTimes(4);
  const missing = sample(404);
  await expect(missing.read()).rejects.toThrow(/404/);
  expect(missing.remote).toHaveBeenCalledTimes(1);
});

test("a auditoria reconhece o manifesto antigo e o arquivo LICENSE-MIT de base64-arraybuffer e has", () => {
  const record = labels({ licenses: [{ type: "MIT" }] }, ["src", "LICENSE-MIT", "licenciamento.js"]);
  expect(record).toEqual({ license: "MIT", notices: ["LICENSE-MIT"] });
  expect(labels({ license: "MIT" }, ["LICENSE.md", "NOTICE.txt", "COPYING"]).notices)
    .toEqual(["COPYING", "LICENSE.md", "NOTICE.txt"]);
});
