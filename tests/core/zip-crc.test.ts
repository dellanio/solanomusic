import { expect, test } from "vitest";
import { crc32 } from "../../src/core/zip";

// Referência bit a bit, independente das tabelas do leitor de arquivos.
function reference(bytes: Uint8Array) {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc ^= bytes[i]!;
    for (let bit = 0; bit < 8; bit++) {
      const low = crc & 1;
      crc >>>= 1;
      if (low) crc ^= 0xedb88320;
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

test("CRC-32 do ZIP confere os vetores de controle e mantém o resultado sem sinal", () => {
  const text = new TextEncoder();
  expect(crc32(new Uint8Array(0))).toBe(0);
  expect(crc32(text.encode("123456789"))).toBe(0xcbf43926);
  expect(crc32(text.encode("The quick brown fox jumps over the lazy dog"))).toBe(0x414fa339);
  expect(crc32(Uint8Array.from({length: 256}, (_, i) => i))).toBe(0x29058c73);
  expect(crc32(new Uint8Array(32))).toBe(0x190a55ad);
});

test("CRC-32 lê somente a janela indicada, inclusive sobras após o último bloco", () => {
  const data = Uint8Array.from({length: 65543}, (_, i) => i * 151 + (i >>> 8) * 31);
  const before = data.slice();
  for (const offset of [0, 1, 2, 3, 5]) {
    for (const size of [0,1,2,3,4,5,6,7,8,9,15,16,17,1023,1024,1025,65535,65536,65537]) {
      const bytes = data.subarray(offset, offset + size);
      expect(crc32(bytes)).toBe(reference(bytes));
    }
  }
  expect(data.every((n, i) => n === before[i])).toBe(true);
});
