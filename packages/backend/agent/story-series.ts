import { v, type Infer } from "convex/values";
import { z } from "zod";
import { maxComicTitleLength } from "../comic-file";
import type { StoryPlan } from "../story-plan";
import { boardFingerprint, type StoryRow } from "./story-edits";

// L’atelier fige la liste. Le modèle ne peut fournir ni clé de brouillon ni identifiant de série.
export const seriesMember = v.object({
  draftKey: v.string(), number: v.number(), title: v.string(),
  projectId: v.optional(v.string()), revision: v.optional(v.number()),
});
export type SeriesMember = Infer<typeof seriesMember>;
const title = z.string().trim().min(1).max(maxComicTitleLength);
export const seriesCreation = z.strictObject({ title });
export const seriesChoice = seriesCreation.extend({
  existing: z.boolean().optional(), reference: z.string().min(1).max(24).optional(),
});
export const seriesSearch = z.strictObject({
  query: z.string().trim().max(maxComicTitleLength).optional(), offset: z.number().int().min(0).optional(),
});
export type SeriesMatch = {
  title: string; reference: string; chapterCount: number; description: string; summary: string;
};
export type SeriesTarget = {
  id: string; title: string; summary: string; revision: number; chapterCount: number; after: number;
  conflicts: string[]; overLimit: boolean;
};
export type SeriesLookup = (input: {
  query: string; offset?: number; inspect?: boolean; reference?: string;
}) => Promise<{ matches: SeriesMatch[]; nextOffset?: number; exact: number; target?: SeriesTarget }>;

export type SeriesProposal = {
  scope: "collection"; title: string; webtoon: boolean; members: SeriesMember[];
  source: number; base: string; rows: StoryRow[]; createdId?: string;
  target?: SeriesTarget; similar?: string[];
};

export function seriesShift(members: SeriesMember[], after = 0) {
  return Math.max(0, after + 1 - members[0].number);
}

export function seriesRows(title: string, webtoon: boolean, members: SeriesMember[], target?: SeriesTarget): StoryRow[] {
  const shift = seriesShift(members, target?.after);
  const format = webtoon ? "webtoon" : "BD";
  const label = target ? `Série ${format} existante · ${target.chapterCount} chapitre${target.chapterCount > 1 ? "s" : ""}`
    : "Nouvelle série " + format;
  return [
    { kind: "chapter", label, after: title },
    ...members.map(m => ({
      kind: "chapter" as const,
      label: `Chapitre ${m.number}${shift ? " → " + (m.number + shift) : ""} · ${m.projectId ? "Sur le compte" : "Sur cet appareil"}`,
      after: m.title,
    })),
  ];
}

export async function proposeSeries(title: string, webtoon: boolean, source: number,
  members: SeriesMember[], plan: StoryPlan, target?: SeriesTarget): Promise<SeriesProposal> {
  const rows = seriesRows(title, webtoon, members, target);
  return { scope: "collection", title, webtoon, source, members, rows, base: await boardFingerprint(plan), target };
}
