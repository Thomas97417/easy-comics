import { v, type Infer } from "convex/values";
import { z } from "zod";
import { maxComicTitleLength } from "../comic-file";
import type { StoryPlan } from "../story-plan";
import { boardFingerprint, type StoryRow } from "./story-edits";

// L’atelier fige la liste. Le modèle propose uniquement un titre.
export const seriesMember = v.object({
  draftKey: v.string(), number: v.number(), title: v.string(),
  projectId: v.optional(v.string()), revision: v.optional(v.number()),
});
export type SeriesMember = Infer<typeof seriesMember>;
export const seriesCreation = z.strictObject({ title: z.string().trim().min(1).max(maxComicTitleLength) });
export type SeriesProposal = {
  scope: "collection"; title: string; webtoon: boolean; members: SeriesMember[];
  source: number; base: string; rows: StoryRow[]; createdId?: string;
};

export async function proposeSeries(title: string, webtoon: boolean, source: number,
  members: SeriesMember[], plan: StoryPlan): Promise<SeriesProposal> {
  const rows: StoryRow[] = [
    { kind: "chapter", label: webtoon ? "Nouvelle série webtoon" : "Nouvelle série BD", after: title },
    ...members.map(m => ({
      kind: "chapter" as const, label: `Chapitre ${m.number} · ${m.projectId ? "Sur le compte" : "Sur cet appareil"}`,
      after: m.title,
    })),
  ];
  return { scope: "collection", title, webtoon, source, members, rows, base: await boardFingerprint(plan) };
}
