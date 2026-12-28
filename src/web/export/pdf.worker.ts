import { writePdf, type PageProof } from "../../workers/export/pdf";
import body from "../../../tools/documentacao/fontes/inter/Inter_400Regular.ttf?inline";
import title from "../../../tools/documentacao/fontes/lora/Lora_700Bold.ttf?inline";
import subtitle from "../../../tools/documentacao/fontes/lora/Lora_400Regular.ttf?inline";
import bravura from "../../../node_modules/vexflow/build/esm/src/fonts/bravura.js?raw";

export type PdfRequest = { title:string; pages:PageProof[] };

function bytes(source:string) {
  const b64=source.match(/base64,([A-Za-z0-9+/=]+)/)?.[1];
  if (!b64) throw new Error("Fonte da prova indisponível.");
  return Uint8Array.from(atob(b64),c=>c.charCodeAt(0));
}

self.onmessage=async(event:MessageEvent<PdfRequest>)=>{
  try {
    const {pages,title:name}=event.data;
    const result=await writePdf(name,pages,{
      title:bytes(title),subtitle:bytes(subtitle),body:bytes(body),music:bytes(bravura),
    });
    self.postMessage({ok:true,value:result},{transfer:[result.buffer]});
  } catch(error) {
    self.postMessage({ok:false,error:error instanceof Error?error.message:"Não foi possível gerar o PDF."});
  }
};
