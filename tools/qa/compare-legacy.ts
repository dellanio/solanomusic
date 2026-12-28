import { open } from "node:fs/promises";
import { compareCopies } from "./legacy";
import { readXml } from "../../src/workers/import/xml";
import { maxXmlBytes } from "../../src/workers/import/limits";

async function read(path:string) {
  if (!/\.(musicxml|mxl|xml)$/i.test(path)) throw new Error();
  const file=await open(path,"r");
  try {
    const info=await file.stat();
    if (!info.isFile() || info.size>maxXmlBytes) throw new Error();
    const bytes=Buffer.alloc(info.size);
    if ((await file.read(bytes)).bytesRead!==bytes.length) throw new Error();
    return readXml(bytes);
  } finally {await file.close();}
}

try {
  if (process.argv.length!==4) throw new Error();
  const reference=await read(process.argv[2]!);
  const candidate=await read(process.argv[3]!);
  const result=compareCopies(reference.project,candidate.project);
  const reports=[reference,candidate].map(item=>({
    source:item.report.source,copy:item.report.result,
    losses:item.report.losses.length,warnings:item.report.warnings.length,
  }));
  console.log(JSON.stringify({reports,...result,requiresReview:true},null,2));
  if (!result.equal || reports.some(r=>r.losses||r.warnings)) process.exitCode=1;
} catch {
  console.error("Forneça duas cópias MusicXML ou MXL legíveis e autorizadas, de até 8 MiB cada.");
  process.exitCode=2;
}
