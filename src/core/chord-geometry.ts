import type { ChordDiagramData } from "./chord-data";

/** Coordenadas compartilhadas pela prova impressa e pelo editor. A primeira
 * corda fica à direita e cada linha de dados representa o centro de uma casa. */
export function diagramGeometry(diagram:ChordDiagramData) {
  const {strings,firstFret,frets,fingers,capo}=diagram;
  const step=24, top=32, headerY=15, left=33;
  const right=left + Math.max(1,strings.length-1)*step;
  const lastFret=Math.max(firstFret+3,...frets.map(n=>n??0));
  const rows=Array.from({length:lastFret-firstFret+1},(_,index)=>({
    fret:firstFret+index, y:top+step*(index+0.5),
  }));
  const bottom=top + step*rows.length;
  const columns=strings.map((_,i)=>({
    string:i+1, x:strings.length===1 ? (left+right)/2 : right-i*step, fret:frets[i]!,
  }));
  const dots=columns.flatMap(({string,x,fret},i)=>{
    if (!fret) return [];
    return [{string,x,fret,y:rows[fret-firstFret]!.y,finger:fingers[i]!}];
  });
  const hold=diagram.barre;
  const barre=hold ? {
    x1:columns[hold.to-1]!.x, x2:columns[hold.from-1]!.x, y:rows[hold.fret-firstFret]!.y,
    finger:hold.finger,
  } : undefined;
  const description=columns.map(({string,fret},i)=>{
    const finger=fingers[i];
    const where=fret===null ? "abafada" : fret===0 ? "solta" :
      "casa "+fret+(finger ? ", dedo "+finger : "");
    return string+"ª corda "+where;
  });
  const label=[
    "Diagrama de "+strings.length+(strings.length===1 ? " corda" : " cordas"),
    capo ? "Capotraste na casa "+capo : "",
    hold ? "Pestana do dedo "+hold.finger+" na casa "+hold.fret+" da corda "+hold.from+" à "+hold.to : "",
    ...description,
  ].filter(Boolean).join(". ")+".";
  return {width:right+18,height:bottom+12,left,right,top,bottom,headerY,step,columns,rows,dots,barre,label};
}
