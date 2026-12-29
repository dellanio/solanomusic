import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { capacity, parseRates, summarizeService, type ServiceSample } from "./audio-cost";
import { workbook } from "./audio-cost-book";

const folder = "build/qa/audio-service";
const read = (name: string) => readFileSync(name, "utf8");
const load = (name: string) => JSON.parse(read(name));

function verifyMp3(path: string) {
  const mp3 = readFileSync(path);
  const probe = JSON.parse(execFileSync("ffprobe", ["-v","error","-select_streams","a:0",
    "-show_entries","stream=codec_name,sample_rate,channels,bit_rate","-of","json",path],
    { encoding: "utf8" })).streams[0];
  assert.equal(probe.codec_name, "mp3");
  assert.equal(Number(probe.sample_rate), 44100);
  assert.equal(Number(probe.bit_rate), 192000);
  assert.equal(probe.channels, 2);
  // Uma única decodificação no host, depois da cronometragem. O processo
  // isolado compara todos os bytes das 30 entregas antes de emitir este arquivo.
  const pcm = execFileSync("ffmpeg", [
    "-nostdin", "-v", "error", "-xerror", "-i", path, "-f", "f32le", "-c:a", "pcm_f32le", "-",
  ], { maxBuffer: 70 * 1024 ** 2 });
  const frames = pcm.length / 8;
  const decodedSeconds = frames / 44100;
  assert.ok(Number.isInteger(frames) && Math.abs(decodedSeconds - 180.25) < 0.1);
  const peak = [0, 0];
  for (let i = 0; i < pcm.length; i += 8) {
    for (let ch = 0; ch < 2; ch++) {
      peak[ch] = Math.max(peak[ch]!, Math.abs(pcm.readFloatLE(i + ch*4)));
    }
  }
  assert.ok(peak.every(p => p > 0.01 && p < 1), "Canal mudo ou saturado.");
  return { probe, decodedSeconds, peak, bytes: mp3.length,
    sha256: createHash("sha256").update(mp3).digest("hex") };
}

function collect() {
  const lines = read(join(folder,"service.log")).split(/\r?\n/);
  function records(label: string) {
    return lines.filter(line => line.startsWith(label + " ")).map(line => JSON.parse(line.slice(label.length+1)));
  }
  const headers = records("SM59_ENV"), tails = records("SM59_DONE");
  assert.equal(headers.length, 1);
  assert.equal(tails.length, 1);
  const image = read(join(folder,"image.id")).trim();
  assert.match(image, /^sha256:[a-f0-9]{64}$/);
  return {
    image, revision: process.env.SERVICE_REVISION ?? null,
    environment: { ...headers[0], ...tails[0] },
    control: verifyMp3(join(folder,"service.mp3")),
    samples: records("SM59_ROW") as ServiceSample[],
  };
}

// Com um relatório existente, recalcular localmente sem Docker, áudio ou rede.
// As versões com tarifas ficam fora do diretório publicado pelo workflow.
const [source, priceFile] = process.argv.slice(2);
const data: ReturnType<typeof collect> = source ? load(source) : collect();
const rates = priceFile ? parseRates(load(priceFile)) : undefined;
const destination = priceFile ? "build/audio-cost-private" : folder;
mkdirSync(destination, { recursive: true });
const [quota,period] = data.environment.cpuMax.split(" ").map(Number);
assert.equal(quota/period, capacity.vcpus);
assert.equal(data.environment.memoryMaxBytes, capacity.gib * 1024 ** 3);
assert.equal(data.environment.network, "none");
assert.equal(data.environment.tailSeconds, 0.25);
assert.ok(data.samples.every(row => row.bytes === data.control.bytes && row.sha256 === data.control.sha256),
  "As entregas não correspondem ao MP3 verificado.");
const summary = summarizeService(data.samples, rates);
const report = {
  revision: data.revision, image: data.image, environment: data.environment, control: data.control,
  capacity, samples: data.samples, summary,
};
writeFileSync(join(destination, "service.json"), JSON.stringify(report, null, 2) + "\n");
if (summary.decision === "incompleta") throw new Error("Medição incompleta. Não estimar o custo.");
writeFileSync(join(destination,"custo.xlsx"), workbook(data.samples, summary, rates));
console.log("SM59_RESUMO", JSON.stringify({ decision: summary.decision, valid: summary.valid,
  serviceMs: summary.serviceMs, queueMs: summary.queueMs, perMinute: summary.perMinute,
  pricing: summary.cost ? "parametrizado" : "sem tarifas" }));
assert.equal(summary.decision,"atingiu","p95 do serviço superior a 90 s fora da fila.");
