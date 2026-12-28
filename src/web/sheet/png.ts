import type { Project } from "../../core/archive";
import { proofPlan } from "../../layout/part";
import type { PageProof } from "../../workers/export/pdf";
import { collectProof } from "../export/proof";

const scale=3; // 216 ppp
const fonts={body:"Inter",title:"Lora",subtitle:"Lora",music:"Bravura"};

/** A prova tem origem embaixo à esquerda. O PNG mantém os glifos e
 * traçados medidos no papel, sem fotografar controles ou a tela. */
function paint({width,height,items}:PageProof) {
  const canvas=document.createElement("canvas");
  canvas.width=Math.ceil(scale*width);
  canvas.height=Math.ceil(scale*height);
  const ctx=canvas.getContext("2d",{alpha:false})!;
  ctx.fillStyle="white";
  ctx.fillRect(0,0,canvas.width,canvas.height);
  ctx.scale(scale,scale);
  for (const item of items) {
    ctx.save();
    ctx.fillStyle=item.white?"white":"#111212";
    ctx.strokeStyle="#111212";
    if (item.type==="text") {
      ctx.font=(item.font==="title"?"700 ":"")+item.size+"px "+fonts[item.font];
      const y=height-item.y;
      if (item.knockout) {
        const box=ctx.measureText(item.value);
        ctx.save();
        ctx.fillStyle="white";
        ctx.fillRect(item.x-0.6,y-box.actualBoundingBoxAscent-0.6,box.width+1.2,
          box.actualBoundingBoxAscent+box.actualBoundingBoxDescent+1.2);
        ctx.restore();
      }
      const stretch=item.stretch??1;
      if(stretch>0 && stretch<1) ctx.transform(stretch,0,0,1,item.x*(1-stretch),0);
      ctx.fillText(item.value,item.x,y);
    } else {
      const [a,b,c,d,e,f]=item.matrix;
      ctx.transform(a,-b,-c,d,e,height-f);
      const path=new Path2D(item.d);
      if (item.fill) ctx.fill(path);
      if (item.stroke) {ctx.lineWidth=item.stroke;ctx.stroke(path);}
    }
    ctx.restore();
  }
  // Só retirar o branco no final. A margem superior contém o título e a
  // esquerda pode conter nomes, dedilhados ou indicações de instrumento.
  const row=canvas.width*4;
  const data=ctx.getImageData(0,0,canvas.width,canvas.height).data;
  let last=data.length-4;
  while (last>=0 && data[last]!>248) last-=4;
  if (last<0) throw new Error("A imagem ficou vazia. Confira a prova de impressão.");
  const out=document.createElement("canvas");
  out.width=canvas.width;
  out.height=Math.min(canvas.height,Math.floor(last/row)+72);
  out.getContext("2d")!.drawImage(canvas,0,0);
  return out;
}

export async function exerciseImage(p:Project,partId:string|undefined,signal:AbortSignal) {
  if (proofPlan(p,partId).length!==1)
    throw new Error("Este trecho ocupa mais de uma página. Baixe o exercício em PDF ou ajuste as quebras.");
  const [page]=await collectProof(p,partId,signal,false);
  const canvas=paint(page!);
  const blob=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(
    image=>image?resolve(image):reject(new Error("O navegador não gerou o PNG.")),"image/png"));
  signal.throwIfAborted();
  return blob;
}

export function saveImage(blob:Blob,title:string) {
  const link=document.createElement("a");
  link.href=URL.createObjectURL(blob);
  link.download=(title.replace(/[^\p{L}\p{N} ._-]/gu,"_").trim()||"Exercício")+".png";
  document.body.append(link);
  link.click();
  link.remove();
  window.setTimeout(()=>URL.revokeObjectURL(link.href),30000);
}
