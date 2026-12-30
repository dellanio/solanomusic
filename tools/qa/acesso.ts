import { mkdir, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import type { Page } from "playwright-core";

const engine = createRequire(import.meta.url).resolve("axe-core/axe.min.js");

/**
 * Executar somente na página de teste com as amostras sintéticas.
 * A árvore acessível e o axe não substituem ouvir um leitor de tela.
 */
export async function audit(page: Page, scene: string) {
  await page.addScriptTag({ path: engine });
  const report = await page.evaluate(async () => {
    await document.fonts.ready;
    if (!("axe" in window)) throw new Error("O verificador de acesso não foi carregado.");
    const axe = window.axe as typeof import("axe-core");
    const result = await axe.run(document, {
      runOnly: { type: "tag", values: ["wcag2a", "wcag2aa", "wcag21a", "wcag21aa", "wcag22aa"] },
      resultTypes: ["violations", "incomplete"],
    });
    function compact(items: typeof result.violations) {
      return items.map(({ id, impact, nodes }) => ({
        id, impact, nodes: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
      }));
    }
    return {
      engine: result.testEngine,
      width: innerWidth, height: innerHeight, scale: devicePixelRatio, language: document.documentElement.lang,
      touch: navigator.maxTouchPoints > 0,
      passed: result.passes.map(item => item.id),
      violations: compact(result.violations),
      incomplete: compact(result.incomplete),
    };
  });
  const browser = page.context().browser();
  if (!browser) throw new Error("Motor do navegador não identificado na verificação de acesso.");
  const browserName = browser.browserType().name();
  const evidence = {
    scene, revision: process.env.SM57_REVISAO ?? process.env.GITHUB_SHA, run: process.env.GITHUB_RUN_ID,
    browserName, browser: browser.version(), ...report,
  };
  await mkdir("build/qa", { recursive: true });
  const prefix = browserName === "chromium" ? "" : browserName + "-";
  await writeFile("build/qa/acesso-" + prefix + scene + ".json", JSON.stringify(evidence, null, 2));
  console.info("SM_ACESSO", scene, "regras aprovadas", report.passed.length,
    "violações", JSON.stringify(report.violations.map(v => v.id)),
    "revisão manual", JSON.stringify(report.incomplete.map(v => v.id)));
  if (prefix) console.info("SM_MOTOR", browserName, browser.version(), scene, report.width, report.height, report.scale, evidence.revision);
  return evidence;
}
