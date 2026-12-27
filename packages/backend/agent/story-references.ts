import { z } from "zod";
import { maxStoryGuideLength, maxVisualCards, storyGuideName } from "./cards";
import type { BoardProposal, StoryRow } from "./story-edits";

const kinds = ["character", "style", "story"] as const;
const referenceEdit = z.strictObject({
  number: z.number().int().min(0).max(maxVisualCards + 1), kind: z.enum(kinds),
  name: z.string().trim().min(1).max(80), description: z.string().trim().max(maxStoryGuideLength),
});
export const referenceEdits = z.strictObject({ cards: z.array(referenceEdit).min(1).max(maxVisualCards + 1) });
type Reference = z.infer<typeof referenceEdit>;
type Snapshot = {
  storyGuide?: string;
  cards: { kind: "character" | "style"; name: string; description: string; image?: string }[];
};
type ReferencesProposal = { scope: "references"; cards: Reference[]; rows: StoryRow[] };
export type StoryProposal = BoardProposal | ReferencesProposal;

export function sharedReferences({ cards, storyGuide }: Snapshot) {
  const visual = cards.map(({ kind, name, description, image }, index) =>
    ({ number: index + 1, kind, name, description, hasImage: !!image }));
  return storyGuide ? [...visual, {
    number: visual.length + 1, kind: "story" as const, name: storyGuideName, description: storyGuide, hasImage: false,
  }] : visual;
}

export function proposeReferences(source: Snapshot, edits: Reference[]): ReferencesProposal {
  const originals = sharedReferences(source);
  const used = new Set<number>();
  const cards: Reference[] = [];
  const rows: StoryRow[] = [];
  const kinds = { style: "Style", character: "Personnage", story: storyGuideName };
  const names = new Set<string>();
  let total = source.cards.length;
  for (const edit of edits) {
    const { number, kind, description } = edit;
    const before = originals[number - 1];
    if (number && (before?.kind !== kind || used.has(number))) throw new Error("Numéro de fiche inconnu, incompatible ou répété.");
    if (number) used.add(number);
    const name = kind === "story" ? storyGuideName : edit.name;
    const key = kind + "/" + name.toLowerCase();
    if (names.has(key) || originals.some(c => c.number !== number && c.kind === kind && c.name.toLowerCase() === name.toLowerCase()))
      throw new Error("Fiche déjà présente. Pour la modifier, utilise son numéro.");
    names.add(key);
    if (!description && !before?.hasImage) throw new Error("Renseigne la description de la fiche.");
    if (kind !== "story" && (description.length > 1500 || (!number && ++total > maxVisualCards)))
      throw new Error("Maximum huit fiches visuelles et 1 500 caractères par description.");
    if (name === before?.name && description === before.description) continue;
    const describe = (card: Reference) => (kind === "story" ? "" : card.name + "\n") + card.description;
    const card = { number, name, kind, description };
    rows.push({ kind: "reference", label: kinds[kind] + (number ? " · Modifier" : " · Créer"),
      before: before && describe(before), after: describe(card) });
    cards.push(card);
  }
  if (!cards.length) throw new Error("Aucun changement.");
  return { scope: "references", cards, rows };
}
