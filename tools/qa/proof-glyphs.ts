import { writeFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { inflateSync } from "node:zlib";
import { pack } from "./pdf-fonts";

// A prova deve advertir exatamente sobre os caracteres indisponíveis no PDF.
// pack confere o SHA-256 de toda a tabela antes de decodificarmos as linhas.
export function glyphMap() {
  const table = JSON.parse(inflateSync(Buffer.from(pack(), "base64")).toString("utf8"));
  function ranges(rows: [number, ...unknown[]][]) {
    const result: number[][] = [];
    for (const [cp] of rows) {
      const last = result.at(-1);
      if (last && last[1] === cp - 1) last[1] = cp;
      else result.push([cp, cp]);
    }
    return result;
  }
  return {
    body: ranges(table.body.rows), title: ranges(table.title.rows),
    subtitle: ranges(table.subtitle.rows), music: ranges(table.music.rows),
  };
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url)
  writeFileSync("src/layout/printable.json", JSON.stringify(glyphMap()) + "\n");
