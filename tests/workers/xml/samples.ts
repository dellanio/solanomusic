import { strToU8, zipSync } from "fflate";

// Casos sintéticos de intercâmbio. Nenhuma partitura de usuário.
export const header = '<part-list><score-part id="P1"><part-name>Teste &amp; revisão</part-name></score-part></part-list>';
export const attributes = "<attributes><divisions>6</divisions><time><beats>4</beats><beat-type>4</beat-type></time></attributes>";
export const rest = "<note><rest/><duration>24</duration></note>";
export const measure = (body: string, n = 1) => '<measure number="' + n + '">' + body + "</measure>";
export const score = (measures: string) => strToU8(
  '<score-partwise version="4.0">' + header + '<part id="P1">' + measures + "</part></score-partwise>",
);
export const plain = score(measure(attributes + rest));
export const manifest = (path: string) => strToU8(
  '<container><rootfiles><rootfile full-path="' + path +
  '" media-type="application/vnd.recordare.musicxml+xml"/></rootfiles></container>',
);
export function bundle(document: Uint8Array, path = "obra/principal.xml") {
  return zipSync({
    "ignorar.xml": strToU8("<outra/>"),
    "META-INF/container.xml": manifest(path),
    [path]: document,
  });
}
const pitch = "<pitch><step>D</step><octave>4</octave></pitch>";
const triplet = "<note>" + pitch + "<duration>2</duration><type>eighth</type>" +
  "<time-modification><actual-notes>3</actual-notes><normal-notes>2</normal-notes></time-modification></note>";
export const ornament = score(
  measure(attributes + '<note><grace slash="yes"/>' + pitch + "</note>" +
    triplet.repeat(3) + "<note><rest/><duration>18</duration></note>") +
  measure("<note>" + pitch + "<duration>24</duration></note>", 2),
);
