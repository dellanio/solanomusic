import fontkit from "@pdf-lib/fontkit";
import {
  PDFDocument, concatTransformationMatrix, popGraphicsState, pushGraphicsState, rgb,
  type PDFFont,
} from "pdf-lib";

import { musicSymbols as special } from "../../layout/glyphs";

export type Typeface = "body" | "title" | "subtitle" | "music";
export type Printable = {
  type:"text"; x:number; y:number; font:Typeface; size:number; value:string; stretch?:number; knockout?:boolean; white?:boolean;
} | {
  type:"path"; d:string; matrix:readonly [number,number,number,number,number,number];
  fill:boolean; stroke:number; white?:boolean;
};
export type PageProof = { width:number; height:number; items:Printable[] };
export type Resources = Record<Typeface, Uint8Array>;

const ink=rgb(0.065,0.07,0.07);
const white=rgb(1,1,1);
function missing(point:number, index:number):never {
  const hex=point.toString(16).padStart(4,"0").toUpperCase();
  throw new Error("Falta o glifo U+"+hex+" na página "+(index+1)+". Substitua o caractere antes de gerar o PDF.");
}

/** Os símbolos SMuFL são contornos do mesmo Bravura do editor. O texto usa fontes incorporadas. */
export async function writePdf(title:string, pages:PageProof[], resources:Resources) {
  if (!pages.length) throw new Error("Escolha ao menos uma página para imprimir.");
  const doc=await PDFDocument.create();
  doc.setTitle(title);
  doc.setCreator("SolanoMusic");
  doc.setProducer("SolanoMusic");
  doc.setLanguage("pt-BR");
  doc.registerFontkit(fontkit);
  const music=fontkit.create(resources.music);
  const shapes=new Map<number,string>();
  const fonts=new Map<Typeface,{face:PDFFont; chars:Set<number>}>();
  async function font(id:Typeface) {
    const found=fonts.get(id);
    if (found) return found;
    // O recorte desta versão de Inter gera caracteres pesquisáveis, mas
    // sem contorno em alguns leitores. Manter o arquivo de texto integral.
    const face=await doc.embedFont(resources[id],{subset:id!=="body"});
    const value={face,chars:new Set(face.getCharacterSet())};
    fonts.set(id,value);
    return value;
  }
  for (const [index,proof] of pages.entries()) {
    if (!proof.items.length) throw new Error("Página "+(index+1)+" vazia. Confira as quebras.");
    const page=doc.addPage([proof.width,proof.height]);
    let activeFace:PDFFont|undefined;
    for (const item of proof.items) {
      if (item.type==="path") {
        page.pushOperators(pushGraphicsState(),concatTransformationMatrix(...item.matrix));
        page.drawSvgPath(item.d,{
          ...(item.fill?{color:item.white?white:ink}:{}),
          ...(item.stroke?{borderColor:ink,borderWidth:item.stroke}:{}),
        });
        page.pushOperators(popGraphicsState());
        continue;
      }
      // O navegador já entregou a posição de cada letra com textLength
      // aplicado. Ajuste somente o contorno horizontal em torno dessa origem.
      const condensed=item.stretch!==undefined && item.stretch>0 && item.stretch<1;
      if(condensed) page.pushOperators(pushGraphicsState(),
        concatTransformationMatrix(item.stretch!,0,0,1,item.x*(1-item.stretch!),0));
      let x=item.x;
      for (const ch of item.value.normalize("NFC")) {
        const cp=ch.codePointAt(0)!;
        const symbol=special.get(cp);
        if (item.font==="music" || symbol!==undefined) {
          const code=symbol??cp;
          const glyph=music.glyphForCodePoint(code);
          const path=shapes.get(code)??glyph.path.toSVG();
          if (!glyph.id || !path) missing(cp,index);
          shapes.set(code,path);
          const size=symbol===undefined?item.size:item.size*1.5;
          const scale=size/music.unitsPerEm;
          const baseline=symbol===undefined?item.y:item.y+item.size*0.28;
          // O contorno OpenType e o PDF têm eixo vertical para cima. A primitiva SVG o inverte.
          page.pushOperators(pushGraphicsState(),concatTransformationMatrix(scale,0,0,-scale,x,baseline));
          page.drawSvgPath(path,{color:ink});
          page.pushOperators(popGraphicsState());
          x+=glyph.advanceWidth*scale;
          continue;
        }
        let current=await font(item.font);
        if (!current.chars.has(cp)) current=await font("body");
        if (cp===0x203f && !current.chars.has(cp)) {
          // A elisão cantada tem a forma de um pequeno arco inferior.
          const w=item.size*0.62;
          page.drawSvgPath("M0 0 Q"+w/2+" "+item.size*0.34+" "+w+" 0",{
            x, y:item.y-item.size*0.04, borderColor:ink, borderWidth:Math.max(0.35,item.size*0.07),
          });
          x+=w;
          continue;
        }
        if (!current.chars.has(cp)) missing(cp,index);
        const width=current.face.widthOfTextAtSize(ch,item.size);
        if (item.knockout) {
          page.drawRectangle({x:x-0.6,y:item.y-1,width:width+1.2,height:item.size*0.92,color:white});
        }
        if (activeFace!==current.face) {
          page.setFont(current.face);
          activeFace=current.face;
        }
        page.drawText(ch,{x,y:item.y,size:item.size,color:item.white?white:ink});
        x+=width;
      }
      if(condensed) page.pushOperators(popGraphicsState());
    }
  }
  return doc.save({addDefaultPage:false});
}
