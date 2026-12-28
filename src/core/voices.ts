import type { Project } from "./archive";
import { staffs } from "./model";
import { fraction } from "./time";

/** Cria a camada apenas na pauta selecionada e somente quando solicitada. */
export function ensureVoice(p:Project,staffId:string,number:number) {
  if (!Number.isInteger(number) || number<1 || number>8) throw new Error("Escolha uma das oito vozes.");
  const line=staffs(p.score).find(staff=>staff.id===staffId);
  if(!line)throw new Error("A pauta não existe na grade.");
  for(const bar of line.measures){
    const duration=bar.pickup??fraction(...bar.meter);
    while(bar.voices.length<number)bar.voices.push({
      id:crypto.randomUUID(),
      events:[{id:crypto.randomUUID(),kind:"rest",start:[0,1],duration,hidden:false}],
    });
  }
}
