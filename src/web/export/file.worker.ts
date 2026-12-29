import { renderArtifact, type Frozen } from "../../workers/export/artifact";

self.onmessage=async(event:MessageEvent<Frozen>)=>{
  try {
    const value=await renderArtifact(event.data);
    self.postMessage({ok:true,value},{transfer:[value.bytes.buffer]});
  } catch(error) {
    self.postMessage({ok:false,error:error instanceof Error && error.name!=="ZodError"
      ?error.message:"Confira o projeto e o trecho escolhido."});
  }
};
