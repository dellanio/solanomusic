import { strToU8 } from "fflate";
import { attributes, header, measure, rest } from "../xml/samples";

// Pauta inferior com duas chaves MIDI e a mesma linha e cabeça. O modelo
// só pode associar um golpe a essa posição. A segunda altura deve sobreviver.
export function drumMap(second: "known" | "missing" | "reused" = "known") {
  const declarations = header.replace("</score-part>",
    '<score-instrument id="i1"><instrument-name>Caixa</instrument-name></score-instrument>' +
    '<score-instrument id="i2"><instrument-name>Chimbal</instrument-name></score-instrument>' +
    '<midi-instrument id="i1"><midi-unpitched>39</midi-unpitched></midi-instrument>' +
    (second === "missing" ? "" : '<midi-instrument id="i2"><midi-unpitched>' +
      (second === "known" ? 43 : 39) + '</midi-unpitched></midi-instrument>') +
    "</score-part>");
  const lower = "<voice>5</voice><staff>2</staff></note>";
  const upper = rest + "<backup><duration>24</duration></backup>";
  const pair = ["i1", "i2"].map(id => '<note><unpitched/><duration>12</duration><instrument id="' + id + '"/>' +
    (id === "i2" && second === "reused" ? "<notehead>x</notehead>" : "") + lower).join("");
  const two = attributes.replace("</attributes>", "<staves>2</staves></attributes>");
  return strToU8('<score-partwise version="4.0">' + declarations + '<part id="P1">' +
    measure(two + upper + rest.replace("</note>", lower)) + measure(upper + pair, 2) + "</part></score-partwise>");
}
