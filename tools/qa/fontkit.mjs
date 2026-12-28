import { inspect } from "./licenca-fontes.mjs";

// Comparação de referência da entrada ES antes de ampliar a cobertura.
export function inspectEdition({ outputs }) {
  return inspect("fontkit", outputs["dist/fontkit.es.js"]);
}
