import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname } from "node:path";
import { setTimeout as delay } from "node:timers/promises";

function check(bytes: Uint8Array, digest: string) {
  if (createHash("sha256").update(bytes).digest("hex") !== digest)
    throw new Error("OSMD com falha de integridade. Confira a versão e remova a cópia divergente.");
  return new TextDecoder().decode(bytes);
}

/** Usado só na prova de leitura. Cada tentativa cria um novo prazo de rede. */
export async function verifiedBundle(path: string, digest: string, request: () => Promise<Response>, waitMs = 750) {
  try {
    return check(await readFile(path), digest);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
  }

  for (let attempt = 1; ; attempt++) {
    let bytes: Uint8Array;
    try {
      const response = await request();
      if (!response.ok) {
        await response.body?.cancel();
        if (response.status < 500 || attempt === 3)
          throw new Error("OSMD indisponível: " + response.status);
        await delay(attempt * waitMs);
        continue;
      }
      bytes = new Uint8Array(await response.arrayBuffer());
    } catch (error) {
      if (attempt === 3 || !(error instanceof TypeError || (error instanceof Error && error.name === "TimeoutError")))
        throw error;
      await delay(attempt * waitMs);
      continue;
    }
    const source = check(bytes, digest);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, bytes, { flag: "wx" });
    return source;
  }
}
