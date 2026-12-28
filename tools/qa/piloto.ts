import { z } from "zod";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const interview=z.object({
  code:z.string().regex(/^[DME]0[1-4]$/),
  weeks:z.number().int().min(0).max(4),
}).strict();
const seconds=z.number().finite().positive().nullable();
const session=z.object({
  code:z.string().regex(/^[IDA]0[1-4]$/),
  created:z.boolean(),edited:z.boolean(),exported:z.boolean(),
  help:z.boolean(),helpBeforeNote:z.boolean(),firstNoteSeconds:seconds,
  previousSeconds:seconds.optional(),solanoSeconds:seconds.optional(),
}).strict();
const sheet=z.object({
  interviews:z.array(interview).max(12),sessions:z.array(session).max(12),
}).strict();

function unique(rows:{code:string}[]) {
  if (new Set(rows.map(item=>item.code)).size!==rows.length)
    throw new Error("Código repetido na mesma rodada.");
}

/** Receber apenas fichas consentidas. A saída não contém códigos nem tempos individuais. */
export function evaluate(input:unknown) {
  const result=sheet.safeParse(input);
  if(!result.success) throw new Error("Registro fora do modelo. Confira campos, códigos e tempos.");
  const {interviews,sessions}=result.data;
  unique(interviews);
  unique(sessions);
  const weekly=interviews.filter(item=>item.code.startsWith("D") && item.weeks===4).length;
  const segments={ I:0,D:0,A:0 };
  let improved=0,within90=0,unaided=0;
  for(const row of sessions) {
    const group=row.code[0] as keyof typeof segments;
    if ((!row.created && (row.firstNoteSeconds!==null || row.edited)) ||
        (row.edited && row.firstNoteSeconds===null) || (row.exported && !row.edited)) {
      throw new Error("Etapas da tarefa inconsistentes.");
    }
    const completed=row.created && row.edited && row.exported;
    if(group==="D") {
      if (row.previousSeconds===undefined || row.solanoSeconds===undefined ||
          (!completed && row.solanoSeconds!==null) ||
          (row.solanoSeconds!==null && row.firstNoteSeconds!==null && row.solanoSeconds<row.firstNoteSeconds))
        throw new Error("Confira os tempos das tarefas docentes.");
      if(completed && row.previousSeconds!==null && row.solanoSeconds!==null &&
          row.solanoSeconds<row.previousSeconds && !row.help && !row.helpBeforeNote) improved++;
    } else if ("previousSeconds" in row || "solanoSeconds" in row) {
      throw new Error("Campo de comparação exclusivo da tarefa docente.");
    }
    if(completed && !row.help && !row.helpBeforeNote) {
      segments[group]++;
      unaided++;
    }
    if(group==="I" && !row.helpBeforeNote && row.firstNoteSeconds!==null && row.firstNoteSeconds<=90)
      within90++;
  }
  const complete=interviews.length===12 && sessions.length===12;
  const reasons:string[]=[];
  if(!complete) reasons.push("Faltam entrevistas ou sessões.");
  if(weekly<3) reasons.push("Uso semanal docente sem confirmação suficiente.");
  if(improved<3) reasons.push("Ganho de tempo docente insuficiente.");
  if(unaided<10) reasons.push("Menos de dez conclusões sem ajuda.");
  if(within90<4) reasons.push("Conferir com iniciantes o tempo até a primeira nota.");
  return {complete,interviews:interviews.length,sessions:sessions.length,weekly,improved,
    unaided,within90,segments,reasons,eligible:!reasons.length};
}

if (process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try {
    const raw=readFileSync(0,"utf8");
    if (raw.length>32000) throw new Error();
    const result=evaluate(JSON.parse(raw));
    console.log(JSON.stringify(result,null,2));
    if (!result.eligible) process.exitCode=2;
  } catch {
    console.error("Entrada recusada. Confira o protocolo do piloto e remova campos pessoais.");
    process.exitCode=1;
  }
}
