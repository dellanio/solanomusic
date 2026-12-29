import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { parseRequest } from "../../src/api/jobs/contracts";
import { dispatch } from "../../src/api/jobs/dispatch";
import { freezeExport, renderArtifact } from "../../src/workers/export/artifact";
import { staggered } from "../../tests/workers/audio/stagger";

// Só dados sintéticos em memória. O despachante usa a mesma revisão local,
// sem conexão à conta, fila externa ou gravação de arquivos de áudio.
const project = staggered();
const sampleRate = 44100;
for (const countIn of [false, true]) for (const metronome of [false, true]) {
  const flags = { countIn, metronome };
  const options = { allowSubstitutes: true, mp3Clicks: flags };
  const frozen = freezeExport(project, { format: "mp3", ...options });
  const local = await renderArtifact(frozen);
  const service = await dispatch(project, parseRequest({
    scoreId: project.score.id, revisionId: project.score.revision,
    operationId: frozen.requestId, format: "mp3", parts: [], options,
  }));
  assert.equal(Buffer.compare(local.bytes, service.bytes), 0, "Saídas local e do serviço divergentes.");
  const input = local.bytes;
  const probe = JSON.parse(execFileSync("ffprobe", [
    "-v", "error", "-select_streams", "a:0", "-show_entries",
    "stream=codec_name,channels,sample_rate,bit_rate", "-of", "json", "pipe:0",
  ], { input, encoding: "utf8" })).streams[0];
  assert.equal(probe.codec_name, "mp3");
  assert.equal(probe.channels, 2);
  assert.equal(Number(probe.sample_rate), sampleRate);
  assert.equal(Number(probe.bit_rate), 192000);
  const pcm = execFileSync("ffmpeg", [
    "-nostdin", "-v", "error", "-i", "pipe:0", "-f", "f32le", "pipe:1",
  ], { input, maxBuffer: 2 * 1024 * 1024 });
  assert.equal(pcm.length % 8, 0);
  const seconds = pcm.length / 8 / sampleRate;
  const expected = countIn ? 4.25 : 2.25;
  assert.ok(Math.abs(seconds - expected) < 0.1);
  const peak = [0, 0];
  const beats = Array<number>(countIn ? 8 : 4).fill(0);
  for (let i = 0; i < pcm.length; i += 8) {
    const frame = i / 8;
    const beat = Math.floor(frame / (sampleRate / 2));
    for (const ch of [0, 1]) {
      const value = Math.abs(pcm.readFloatLE(i + ch * 4));
      peak[ch] = Math.max(peak[ch]!, value);
      if (beat < beats.length && frame % (sampleRate / 2) < sampleRate / 10)
        beats[beat] = Math.max(beats[beat]!, value);
    }
  }
  assert.ok(peak.every(v => v > 0.01 && v < 1));
  if (countIn) {
    assert.ok(beats.slice(0, 4).every(v => v > 0.01));
    assert.ok(beats[0]! > Math.max(...beats.slice(1, 4)));
  }
  // No quarto tempo da música todas as seis partes estão em pausa.
  const last = beats.at(-1)!;
  assert.ok(metronome ? last > 0.01 : last < 0.0005);
  console.log(JSON.stringify({ ...flags, bytes: input.length, seconds, peak, beats }));
}
