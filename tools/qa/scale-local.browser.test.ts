import { afterAll, beforeAll, expect, test } from "vitest";
import { local } from "./scale-local";
import { sizes } from "./scale-project";

let probe: Awaited<ReturnType<typeof local>>;
beforeAll(async () => { probe = await local(); }, 30000);
afterAll(async () => { await probe?.close(); });

for (const size of ["small", "large"] as const) {
  test("SM-58 reabre a obra " + size + " em outra página sem trocar a revisão local", async () => {
    const result = await probe.measure(size, 17);
    expect(result.size).toEqual(sizes[size]);
    expect(result.revision).toBe(17);
    if (size === "large") expect(result.storedChars).toBeLessThan(5 * 1024 * 1024);
    console.log("SM-58 " + size + " · JSON " + result.bytes + " bytes · registro local " +
      result.storedChars + " unidades UTF-16");
  }, 30000);
}
