import type { Typeface } from "../workers/export/pdf";
import ranges from "./printable.json";

/** O PDF desenha estes caracteres como contornos Bravura. */
export const musicSymbols=new Map([
  [0x266d,0xe260],[0x266e,0xe261],[0x266f,0xe262],[0x2669,0xe1d5],[0x266a,0xe1d7],
  [0x1d12a,0xe263],[0x1d12b,0xe264],
]);

function known(face:Typeface,cp:number) {
  const list=ranges[face];
  let from=0,to=list.length;
  while(from<to) {
    const mid=(from+to)>>>1;
    const [first,last]=list[mid]!;
    if(cp<first!) to=mid;
    else if(cp>last!) from=mid+1;
    else return true;
  }
  return false;
}

/** Mesma política da saída, incluindo o arco gráfico de elisão e o recurso ao texto em Inter. */
export function missingGlyphs(value:string,face:Typeface) {
  const absent=new Set<string>();
  for(const ch of value) {
    const cp=ch.codePointAt(0)!;
    const code=musicSymbols.get(cp);
    if(face==="music" || code!==undefined || face==="body" && cp>=0xe000 && cp<=0xf8ff) {
      if(known("music",code??cp)) continue;
    } else if(cp===0x203f || known(face,cp) || known("body",cp)) continue;
    absent.add("U+"+cp.toString(16).padStart(4,"0").toUpperCase());
  }
  return [...absent];
}
