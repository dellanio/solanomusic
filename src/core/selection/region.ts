import type { Project } from "../archive";
import type { Fraction } from "../time";

export type Place = { index: number; at: Fraction };
export type RegionSelection = {
  staffId: string; staffCount?: number;
  voice: number; voiceCount?: number;
  from: Place; to: Place;
};
export type Layer = "notes" | "text" | "chords" | "articulations" | "dynamics";
export type RegionAction = (
  | { kind: "copy"; target: Place & { staffId: string; voice: number };
      pitch?: "sound" | "written"; layers?: Layer[]; detachGroups?: boolean }
  | { kind: "accent" }
  | { kind: "erase" }
  | { kind: "remove"; through: number }
) & { repairLinks?: boolean };

export type RegionPreview = {
  project: Project; voiceId: string; start: Fraction; ids: string[];
  summary: string; duration: Fraction; affected: number; replaced: number;
  warnings: string[]; requiresConfirmation: boolean;
  sounds: { from: number; to: number; written: number }[];
};

export function previewRegion(_p: Project, _area: RegionSelection, _action: RegionAction): RegionPreview {
  throw new Error("Prévia da região indisponível.");
}
