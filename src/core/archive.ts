import { checkPositions, positionRule } from "./indications";
import { strToU8, zipSync } from "fflate";
import { directory, extract } from "./zip";
import { z } from "zod";
import { identifier, tempoUnit, parseScore, staffs, partFor, validateGrid } from "./model";
import { instrumentSchema } from "./instruments/profile";
import { validateTab } from "./instruments/tab";
import { hitById } from "./instruments/kit";

const names = ["score.json", "layouts.json", "instruments.json"] as const;
const maxBytes = 8 * 1024 * 1024;
export const maxProjectBytes = 16 * 1024 * 1024;
const decoder = new TextDecoder("utf-8", { fatal: true });

const lyricGuide=z.object({
  staffId:identifier, voice:z.number().int().min(1).max(8), verse:z.number().int().min(1).max(16),
}).strict();
export type LyricGuide=z.infer<typeof lyricGuide>;
const override = z.object({
  partId: identifier.optional(),
  systemBreaks: z.array(identifier).optional(),
  pageBreaks: z.array(identifier).optional(),
  columns: z.number().int().min(1).max(16).optional(),
  paper: z.enum(["A4","Carta"]).optional(),
  landscape: z.boolean().optional(),
  margin: z.number().min(5).max(40).optional(),
  staffSize: z.number().min(4).max(10).optional(),
  staffGap: z.number().min(0).max(20).optional(),
  systemGap: z.number().min(0).max(35).optional(),
  showTab: z.boolean().optional(),
  hideEmpty: z.boolean().optional(),
  studyParts: z.array(identifier).min(1).max(64).optional(),
  lyricGuides:z.array(lyricGuide).min(1).max(16).optional(),
  multiRest: z.boolean().optional(),
  positions: z.array(positionRule).max(8192).optional(),
  align: z.enum(["top","center","justify"]).optional(),
  hideNumbers: z.boolean().optional(),
  heading: z.string().max(120).optional(),
  footer: z.string().max(120).optional(),
}).strict();
export type Override = z.infer<typeof override>;

// A ordem acompanha os inícios da grade, sem prender um título à pauta que
// ocupa a primeira posição. Projetos com apenas breaks permanecem válidos.
const exerciseBlock = z.object({
  id: identifier,
  title: z.string().max(80),
  origin: z.object({
    scoreId: identifier, revision: z.number().int().nonnegative().safe(),
    first: z.number().int().positive().safe(), last: z.number().int().positive().safe(),
  }).strict().refine(o=>o.last>=o.first).optional(),
}).strict();
export type ExerciseBlock = z.infer<typeof exerciseBlock>;

const layout = z.object({
  blocks: z.array(exerciseBlock).min(1).max(128).optional(),
  overrides: z.array(override).optional(),
  composer: z.string().max(120).optional(),
  arranger: z.string().max(120).optional(),
  bpm: z.number().int().min(20).max(320).optional(),
  tempoUnit: tempoUnit.optional(),
  view: z.enum(["concert", "written"]), breaks: z.array(identifier),
}).strict();
const projectSchema = z.object({
  score: z.unknown(), instruments: z.array(instrumentSchema).min(1), layouts: layout,
}).strict();
const digest = z.object({
  size: z.number().int().nonnegative().max(maxProjectBytes),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
}).strict();
const manifest = z.object({
  schemaVersion: z.union([z.literal(1),z.literal(2)]),
  files: z.object({ "score.json": digest, "layouts.json": digest, "instruments.json": digest }).strict(),
}).strict();

export function parseProject(value: unknown) {
  const data = projectSchema.parse(value);
  const score = parseScore(data.score);
  validateGrid(score);
  const ids = new Set(data.instruments.map(item => item.id));
  if (ids.size !== data.instruments.length || score.parts.some(part => !ids.has(part.instrumentId))) {
    throw new Error("Vínculo de instrumento inválido.");
  }
  const profiles = new Map(data.instruments.map(profile => [profile.id, profile]));
  for (const staff of staffs(score)) {
    const profile = profiles.get(partFor(score, staff.id).instrumentId)!;
    for (const measure of staff.measures) for (const voice of measure.voices) {
      for (const note of voice.events) {
        if (note.kind !== "note") continue;
        validateTab(profile, note);
        if (note.hit) {
          const hit = hitById(profile, note.hit);
          if (!hit || hit.midi !== note.midi || hit.head !== (note.head ?? "normal"))
            throw new Error("Golpe incompatível com o mapa de percussão.");
        }
      }
    }
  }
  const measures = new Set(staffs(score).flatMap(staff => staff.measures.map(m => m.id)));
  const breaks = data.layouts.breaks;
  if (new Set(breaks).size !== breaks.length || breaks.some(id => !measures.has(id))) {
    throw new Error("Quebra de sistema inválida.");
  }
  const blocks = data.layouts.blocks;
  if (blocks) {
    const first = score.parts[0]!.measures;
    const marked = new Set(breaks);
    const starts = first.filter((m,i)=>i===0 || marked.has(m.id));
    if (blocks.length!==starts.length || new Set(blocks.map(b=>b.id)).size!==blocks.length ||
        breaks.some(id=>!starts.some(m=>m.id===id))) {
      throw new Error("Confira os identificadores e a ordem dos exercícios da folha.");
    }
  }
  const owners = new Set<string | undefined>();
  for (const item of data.layouts.overrides ?? []) {
    if (owners.has(item.partId)) throw new Error("Diagramação repetida.");
    owners.add(item.partId);
    const part = item.partId ? score.parts.find(p => p.id === item.partId) : score.parts[0];
    if (!part) throw new Error("Parte de diagramação inexistente.");
    if(item.lyricGuides) {
      const choices=new Set<string>();
      for(const line of item.lyricGuides) {
        const key=JSON.stringify([line.staffId,line.voice,line.verse]);
        if(!item.partId || partFor(score,line.staffId).id===item.partId || choices.has(key))
          throw new Error("Confira as letras de referência da parte.");
        choices.add(key);
      }
    }
    if (item.studyParts) {
      const ids=new Set(item.studyParts);
      if(item.partId || ids.size!==item.studyParts.length || score.parts.filter(p=>ids.has(p.id)).length!==ids.size)
        throw new Error("Confira os instrumentos da grade de estudo.");
    }
    const allowed = new Set(part.measures.map(m => m.id));
    for (const list of [item.systemBreaks ?? [], item.pageBreaks ?? []]) {
      if (new Set(list).size !== list.length || list.some(id => !allowed.has(id)))
        throw new Error("Quebra inválida nesta parte.");
    }
  }
  checkPositions(score,data.layouts);
  return { ...data, score };
}

export type Project = ReturnType<typeof parseProject>;
type ReadResult =
  | { status: "ok"; project: Project }
  | { status: "unsupported"; bytes: Uint8Array; message: string };

async function sha256(bytes: Uint8Array) {
  const hash = await crypto.subtle.digest("SHA-256", new Uint8Array(bytes));
  return Array.from(new Uint8Array(hash), n => n.toString(16).padStart(2, "0")).join("");
}

function encode(value: unknown) {
  return strToU8(JSON.stringify(value));
}

/** Conservar o formato 1 sempre que couber. O formato 2 aceita Deflate com expansão limitada. */
export async function writeProject(value: unknown): Promise<Uint8Array> {
  const project = parseProject(value);
  const payload = {
    "score.json": encode(project.score),
    "layouts.json": encode(project.layouts),
    "instruments.json": encode(project.instruments),
  };
  const files: Record<string, z.infer<typeof digest>> = {};
  for (const name of names) {
    const bytes = payload[name];
    files[name] = { size: bytes.length, sha256: await sha256(bytes) };
  }
  const rawSize=names.reduce((size,key)=>size+payload[key].length,0);
  const mtime=new Date(2000,0,1);
  if (rawSize<=maxBytes) {
    const plain=zipSync({ "manifest.json": encode({ schemaVersion:1, files }), ...payload },{level:0,mtime});
    if (plain.length<=maxBytes) return plain;
  }
  const header=encode({schemaVersion:2,files});
  if(rawSize+header.length>maxProjectBytes) throw new Error("O projeto expandido ultrapassa 16 MiB.");
  const bytes=zipSync({"manifest.json":[header,{level:0}], ...payload},{level:6,mtime});
  if (bytes.length > maxBytes) throw new Error("O projeto ultrapassa 8 MiB.");
  return bytes;
}

function decode(bytes: Uint8Array): unknown {
  return JSON.parse(decoder.decode(bytes));
}

export async function readProject(input: Uint8Array, verifySource?: (source: unknown) => boolean): Promise<ReadResult> {
  if (input.length < 22 || input.length > maxBytes) throw new Error("Tamanho de projeto inválido.");
  // Uma cópia explícita também isola Buffer do Node, cujo slice compartilha memória.
  const bytes = new Uint8Array(input);
  const entries=directory(bytes,{maxBytes,maxEntries:64,maxExpandedBytes:maxProjectBytes});
  const head=entries.get("manifest.json");
  if(!head) throw new Error("Manifesto ausente.");
  if(head.method!==0 || head.size>16384) throw new Error("Manifesto incompatível.");
  const raw=decode(extract(head));
  const { schemaVersion } = z.object({ schemaVersion: z.number().int().positive().safe() }).parse(raw);
  if (schemaVersion !== 1 && schemaVersion !== 2) {
    return {status:"unsupported",bytes,
      message:"Versão "+schemaVersion+" incompatível. Arquivo original preservado."};
  }
  const {files}=manifest.parse(raw);
  if(entries.size!==names.length+1) throw new Error("Estrutura ZIP inválida.");
  const data={} as Record<(typeof names)[number],Uint8Array>;
  for(const name of names) {
    const member=entries.get(name);
    if(!member || member.size!==files[name].size) throw new Error("Falha de integridade em "+name);
    if(schemaVersion===1 && member.method!==0)
      throw new Error("Entrada ZIP incompatível com o formato 1.");
    const item=extract(member);
    if(await sha256(item)!==files[name].sha256) throw new Error("Falha de integridade em "+name);
    data[name]=item;
  }
  // Os recibos históricos usavam a ordem do projeto na gravação. Conservar
  // também a ordem interna dos campos, anterior à normalização do leitor atual.
  const source = {
    score: decode(data["score.json"]!),
    instruments: decode(data["instruments.json"]!),
    layouts: decode(data["layouts.json"]!),
  };
  const project = parseProject(source);
  if (verifySource && !verifySource(source)) throw new Error("O projeto diverge da gravação.");
  return { status: "ok", project };
}
