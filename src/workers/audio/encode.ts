import { Mp3Encoder } from "@breezystack/lamejs";
import type { Project } from "../../core/archive";
import type { PlaybackOptions } from "../../core/play/plan";
import { renderPcm, type Pcm } from "./render";

export type EncoderConstructor = new (channels: number, rate: number, kbps: number) => {
  encodeBuffer(left: Int16Array, right: Int16Array): ArrayLike<number>;
  flush(): ArrayLike<number>;
  dispose?(): void;
};

/** Um codificador por saída. Trocar o módulo não exige mudar a síntese nem o projeto. */
export function encodeMp3(pcm: Pcm, Encoder: EncoderConstructor = Mp3Encoder): Uint8Array<ArrayBuffer> {
  if (pcm.channels !== 2 || pcm.sampleRate !== 44100 || !Number.isSafeInteger(pcm.frames) ||
      pcm.frames <= 0 || pcm.frames > 601 * 44100) {
    throw new Error("PCM inválido. Use áudio estéreo a 44,1 kHz com até 10 minutos e cauda.");
  }
  const encoder = new Encoder(2, 44100, 192);
  // Um quadro tem 1152 amostras e até 627 bytes a 192 kbit/s. Reservar o atraso e a descarga final.
  const output = new Uint8Array((Math.ceil(pcm.frames / 1152) + 4) * 627);
  let written = 0;
  let frames = 0;
  let peak = 0;
  function append(chunk: ArrayLike<number>) {
    if (written + chunk.length > output.length) throw new Error("O MP3 excedeu o tamanho previsto.");
    output.set(chunk, written);
    written += chunk.length;
  }

  try {
    // O codificador integrado consome as duas entradas de forma síncrona.
    // Preservar a posse dos blocos para implementações externas.
    for (const { left, right } of pcm.blocks(Encoder === Mp3Encoder)) {
      if (!left.length || left.length > 1152 || left.length !== right.length ||
          frames + left.length > pcm.frames) throw new Error("Bloco de áudio inválido.");
      for (let i = 0; i < left.length; i++) {
        peak = Math.max(peak, Math.abs(left[i]!), Math.abs(right[i]!));
      }
      if (peak >= 32767) throw new Error("O áudio saturou. Diminua o volume e tente novamente.");
      frames += left.length;
      append(encoder.encodeBuffer(left, right));
    }
    if (frames !== pcm.frames) throw new Error("O sinal de áudio foi interrompido.");
    if (!peak) throw new Error("O áudio ficou em silêncio. Confira as partes e seus volumes.");
    append(encoder.flush());
    if (!written) throw new Error("O codificador não produziu áudio.");
    return output.slice(0, written);
  } finally {
    encoder.dispose?.();
  }
}

export function renderMp3(
  project: Project,
  options: PlaybackOptions = {},
  Encoder: EncoderConstructor = Mp3Encoder,
): Uint8Array<ArrayBuffer> {
  return encodeMp3(renderPcm(project, options), Encoder);
}
