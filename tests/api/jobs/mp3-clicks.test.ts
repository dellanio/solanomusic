import { expect, test } from "vitest";
import { parseRequest } from "../../../src/api/jobs/contracts";
import { dispatch } from "../../../src/api/jobs/dispatch";
import { serverRenderers } from "../../../src/api/jobs/render";
import { delayedVoice, staggered } from "../../workers/audio/stagger";

const legacy = {
  scoreId: "ensemble", revisionId: 18, operationId: "pedido-18", format: "mp3", parts: [],
  options: { allowSubstitutes: true },
};
const request = { ...legacy, options: {
  ...legacy.options, mp3Clicks: { countIn: true, metronome: true },
} };

test("o contrato preserva pedidos anteriores e só admite opções booleanas de clique no MP3", () => {
  expect(parseRequest(legacy)).toEqual(legacy);
  let parsed;
  expect(() => { parsed = parseRequest(request); }).not.toThrow();
  expect(parsed).toEqual(request);
  expect(parseRequest({ ...request, options: { ...request.options,
    mp3Clicks: { countIn: false, metronome: false } } })).toEqual(legacy);
  for (const format of ["midi", "pdf", "musicxml", "mxl", "solano"]) {
    expect(() => parseRequest({ ...request, format })).toThrow();
  }
  for (const mp3Clicks of [true, { countIn: 1 }, { metronome: "sim" }, { guide: true }]) {
    expect(() => parseRequest({ ...request, options: { mp3Clicks } })).toThrow();
  }
});

test("o serviço só exige o timbre das partes com notas na rota do trecho", () => {
  const p = delayedVoice();
  const validate = (endMeasure: number) => serverRenderers.mp3.validate!(p, {
    ...request, format: "mp3", options: { allowSubstitutes: true, endMeasure },
  });
  expect(() => validate(0)).not.toThrow();
  expect(() => validate(1)).toThrow(/sem timbre/);
});

test("o serviço acrescenta uma só contagem à grade e às seleções de uma ou mais partes", async () => {
  for (const parts of [[], ["p0"], ["p0", "p1"]]) {
    const result = await dispatch(staggered(), { ...request, parts, format: "mp3" });
    expect(Math.abs(result.bytes.length / 24000 - 4.25)).toBeLessThan(0.1);
    expect(result.warnings.join(" ")).toMatch(/contagem.*metrônomo/i);
  }
}, 30000);
