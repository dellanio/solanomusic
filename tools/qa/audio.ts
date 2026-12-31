import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  closeSync, mkdirSync, mkdtempSync, openSync, readSync, rmSync, statSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { performance } from "node:perf_hooks";
import { encodeMp3 } from "../../src/workers/audio/encode";
import { renderPcm } from "../../src/workers/audio/render";
import { reference } from "../../tests/workers/audio/sample";

const directory = "build/qa";
const file = join(directory, "ensaio.mp3");
mkdirSync(directory, { recursive: true });
const project = reference();
const timesMs: number[] = [];
const cpuMs: number[] = [];
let proof: Uint8Array | undefined;
for (let i = 0; i < 30; i++) {
  const cpu = process.cpuUsage();
  const start = performance.now();
  const pcm = renderPcm(project, { mix: { p1: { solo: true } } });
  assert.equal(pcm.musicSeconds, 180);
  assert.equal(pcm.seconds, 180.25);
  assert.equal(pcm.partIds.length, 6);
  const bytes = encodeMp3(pcm);
  timesMs.push(Math.round(performance.now() - start));
  const used = process.cpuUsage(cpu);
  cpuMs.push(Math.round((used.user + used.system) / 1000));
  if (!proof) {
    proof = bytes;
    writeFileSync(file, bytes);
  } else {
    assert.equal(Buffer.compare(bytes, proof), 0, "A mesma revisão produziu MP3 diferentes.");
  }
  console.log("Execução " + (i + 1) + "/30 em " + timesMs[i] + " ms");
}

const probe = JSON.parse(execFileSync("ffprobe", [
  "-v", "error", "-select_streams", "a:0", "-show_entries", "stream=codec_name,sample_rate,channels,bit_rate",
  "-of", "json", file,
], { encoding: "utf8" })).streams[0];
assert.equal(probe.codec_name, "mp3");
assert.equal(Number(probe.sample_rate), 44100);
assert.equal(Number(probe.bit_rate), 192000);
assert.equal(probe.channels, 2);

// Uma decodificação independente basta porque cada uma das 30 saídas foi
// comparada byte a byte. Ler o sinal em blocos, removendo-o até em caso de erro.
const temp = mkdtempSync(join(tmpdir(), "solano-audio-"));
try {
  const raw = join(temp, "decoded.f32");
  execFileSync("ffmpeg", [
    "-nostdin", "-v", "error", "-i", file, "-f", "f32le", "-c:a", "pcm_f32le", raw,
  ]);
  const frames = statSync(raw).size / 8;
  assert.ok(Number.isInteger(frames));
  const decodedSeconds = frames / 44100;
  const errorMs = Math.abs(decodedSeconds - 180.25) * 1000;
  assert.ok(errorMs < 100, "Duração MP3 fora de tolerância.");
  const peak = [0, 0];
  const power = [0, 0];
  let intro = 0;
  let tail = 0;
  const block = Buffer.alloc(65536);
  const fd = openSync(raw, "r");
  try {
    let frame = 0;
    while (frame < frames) {
      const n = readSync(fd, block, 0, block.length, null);
      assert.ok(n > 0 && n % 8 === 0);
      for (let i = 0; i < n; i += 8, frame++) {
        for (const ch of [0, 1]) {
          const v = Math.abs(block.readFloatLE(i + 4 * ch));
          peak[ch] = Math.max(peak[ch]!, v);
          power[ch] = power[ch]! + v * v;
          if (frame < 44100 / 4) intro = Math.max(intro, v);
          if (frame > 180.08 * 44100 && frame < 180.2 * 44100) tail = Math.max(tail, v);
        }
      }
    }
  } finally {
    closeSync(fd);
  }
  const rms = power.map(sum => Math.sqrt(sum / frames));
  assert.ok(peak.every(v => v > 0.01 && v < 1), "Canal mudo ou saturado após decodificação.");
  assert.ok(rms.every(v => v > 0.001), "Nível médio insuficiente.");
  assert.ok(intro > 0.001 && tail > 0.001, "Confira o início e a cauda do áudio.");
  const sorted = [...timesMs].sort((a, b) => a - b);
  const p50Ms = sorted[Math.ceil(sorted.length * 0.5) - 1]!;
  const p95Ms = sorted[Math.ceil(sorted.length * 0.95) - 1]!;
  const result = {
    probe, musicSeconds: 180, tailSeconds: 0.25, decodedSeconds, errorMs,
    peak, rms, intro, tail, repetitions: timesMs.length, p50Ms, p95Ms, timesMs,
    cpuMs, p95CpuMs: [...cpuMs].sort((a,b) => a-b)[Math.ceil(cpuMs.length * 0.95) - 1],
    scope: "Síntese e codificação locais, sem tempo de espera em fila.",
  };
  writeFileSync(join(directory, "audio.json"), JSON.stringify(result, null, 2) + "\n");
  console.log(JSON.stringify(result));
  assert.ok(p95Ms <= 90000, "p95 local superior a 90 s.");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
