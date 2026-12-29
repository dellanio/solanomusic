import { invalid, type Node } from "./xml-nodes";

// Dados musicais que não têm outra posição no documento. sound e listening
// também podem pertencer a direction. link e bookmark admitem metadados.
const events = new Set(["note", "backup", "forward", "direction", "attributes", "harmony",
  "figured-bass", "print", "barline", "grouping"]);
const unique = new Map<string, readonly string[]>([
  ["pitch", ["step", "octave", "alter"]],
  ["staff-tuning", ["tuning-step", "tuning-octave", "tuning-alter"]],
  ["attributes", ["divisions", "staves"]],
  ["transpose", ["chromatic", "diatonic", "octave-change"]],
  ["staff-details", ["staff-lines", "capo"]],
  ["key", ["fifths", "mode"]],
  ["direction", ["voice", "staff", "offset", "sound"]],
  ["harmony", ["staff", "offset"]],
  ["sound", ["offset"]],
]);

/** Conferir a árvore original antes de normalizar as duas organizações.
 * Um evento fora de lugar não aparece nas contagens posteriores. A leitura
 * SAX já limita o número de elementos e a profundidade desta travessia. */
export function checkStructure(root: Node, timewise: boolean) {
  const outer = timewise ? "measure" : "part";
  const inner = timewise ? "part" : "measure";
  function visit(parent: Node) {
    const fields = unique.get(parent.name);
    if (fields) for (const key of fields) {
      if (parent.children.filter(c => c.name === key).length > 1) {
        invalid("Indicação repetida em " + parent.name + " — " + key + ".");
      }
    }
    for (const child of parent.children) {
      const name = child.name;
      if (((name === outer || name === "part-list") && parent !== root) ||
          (name === inner && parent.name !== outer) ||
          (name === "score-part" && parent.name !== "part-list")) {
        invalid("Parte ou compasso fora da organização declarada.");
      }
      if (parent.name !== inner && (events.has(name) ||
          ((name === "sound" || name === "listening") && parent.name !== "direction"))) {
        invalid("Elemento musical fora da parte ou do compasso — " + name + ".");
      }
      if (child.children.length) visit(child);
    }
  }
  visit(root);
}
