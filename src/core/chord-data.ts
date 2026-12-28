import { z } from "zod";

const coordinate = z.number().int().min(1).max(24);
const fret = z.number().int().min(0).max(48);
const finger = z.number().int().min(1).max(4);
const barre = z.object({
  from: coordinate, to: coordinate, fret: fret.positive(), finger,
}).strict();

/** Mesma numeração da TAB. O índice zero representa a primeira corda ou ordem.
 * Casa nula abafa a corda e zero a deixa solta. Casas contam a partir do capo. */
export const diagramSchema = z.object({
  strings: z.array(z.number().int().min(0).max(127)).min(1).max(24),
  capo: fret,
  firstFret: fret.positive(),
  frets: z.array(fret.nullable()).min(1).max(24),
  fingers: z.array(finger.nullable()).min(1).max(24),
  barre: barre.optional(),
}).strict().superRefine((diagram, ctx) => {
  const { strings, capo, firstFret, frets, fingers, barre } = diagram;
  function issue(field: string, message: string) {
    ctx.addIssue({code:"custom",path:[field],message});
  }
  if (strings.length !== frets.length || strings.length !== fingers.length) {
    issue("strings","Indique a casa e o dedo de cada corda.");
    return;
  }
  if (firstFret + capo > 48) issue("firstFret","O início do diagrama fica fora do braço.");
  if (frets.every(value => value === null)) issue("frets","Deixe ao menos uma corda soar.");
  for (const [i, value] of frets.entries()) {
    if ((value === null || value === 0) && fingers[i] !== null) {
      issue("fingers","Retire o dedo da corda " + (i+1) + " solta ou abafada.");
    }
    if (value !== null && value > 0 && value < firstFret) {
      issue("firstFret","A posição inicial ultrapassou a casa da corda " + (i+1) + ".");
    }
    if ((value ?? 0) + capo > 48 || strings[i]! + capo + (value ?? 0) > 127) {
      issue("frets","A corda " + (i+1) + " excedeu o alcance da digitação.");
    }
  }
  if (!barre) return;
  if (barre.from >= barre.to || barre.to > strings.length || barre.fret < firstFret || barre.fret + capo > 48) {
    issue("barre","Indique a pestana da corda de menor número para a maior, dentro das casas visíveis.");
    return;
  }
  for (let i = barre.from - 1; i < barre.to; i++) {
    const value = frets[i]!;
    if (value === null || value < barre.fret) {
      issue("barre","A pestana não coincide com a casa da corda " + (i+1) + ".");
    } else if (fingers[i] !== null && (value === barre.fret) !== (fingers[i] === barre.finger)) {
      issue("barre","Confira o dedo da pestana na corda " + (i+1) + ".");
    }
  }
});

const original = z.string().max(128).regex(/\S/u);
const detail = z.string().min(1).max(32);
export const chordFields = {
  chordAnalysis: z.object({
    original, root: detail, quality: z.string().max(32), bass: detail.optional(),
    tensions: z.array(detail).max(64), alterations: z.array(detail).max(64),
  }).strict().optional(),
  diagram: diagramSchema.optional(),
  chordReview: z.object({
    original, semitones: z.number().int().safe(), reason: z.enum(["text","diagram","both"]),
  }).strict().optional(),
};
export type ChordDiagramData = z.infer<typeof diagramSchema>;
export type ChordAnalysis = NonNullable<z.infer<typeof chordFields.chordAnalysis>>;

export function validateDiagram(value:unknown):ChordDiagramData {
  const result=diagramSchema.safeParse(value);
  if (!result.success) {
    const message=result.error.issues.find(issue=>issue.code==="custom")?.message;
    throw new Error(message ?? "Confira afinação, casas, dedos e pestana do diagrama.");
  }
  return result.data;
}
