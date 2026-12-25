import { z } from "zod";
import { normalizeSearchText } from "../search-text";

// Names are local to the approved sequence. They never address a stored file.
const subject = z.strictObject({
  name: z.string().trim().min(1).max(100),
  appearance: z.string().trim().max(240).optional(),
});
export const continuity = z.strictObject({
  characters: z.array(subject).max(8),
  location: subject.optional(),
  pages: z.array(z.number().int().min(1).max(100)).max(2).optional(),
  references: z.array(z.strictObject({
    number: z.number().int().min(1).max(8), role: z.string().trim().min(1).max(100),
  })).max(8).optional(),
});
type Continuity = z.infer<typeof continuity>;
type Picture = { edit: boolean; continuity?: Continuity };

export function drawingCards<T extends { kind: string; name: string }>(cards: T[], picture: Picture) {
  if (!picture.continuity) return cards;
  const cast = new Set(picture.continuity.characters.map(c => normalizeSearchText(c.name)));
  return cards.filter(card => card.kind === "style" || cast.has(normalizeSearchText(card.name)));
}

function subjects(guide: Continuity) {
  const items = new Map<string, z.infer<typeof subject>>();
  for (const character of guide.characters) items.set("person:" + normalizeSearchText(character.name), character);
  if (guide.location) items.set("place:" + normalizeSearchText(guide.location.name), guide.location);
  return items;
}

// Recompute from the retained plan and the completed prefix, including after a
// partial approval or a retry. Never let a retouch act as another image's source.
export function visualContinuity(drawings: Picture[], index: number, flagged?: ReadonlySet<number>) {
  const current = drawings[index];
  if (current.edit) return [];
  // During review all shots exist, but flagged ones are unreliable models.
  const previous = drawings.flatMap((drawing, i) => {
    if (drawing.edit || i === index || (flagged ? flagged.has(i) : i >= index)) return [];
    return [{ index: i, subjects: drawing.continuity && subjects(drawing.continuity) }];
  });
  // Older plans have no cast. Keep the visual baseline and the last shot.
  if (!current.continuity) {
    return previous.filter((_, i) => i === 0 || i === previous.length - 1)
      .map(({ index }) => ({ index, label: "style et éléments communs uniquement" }));
  }
  const visible = subjects(current.continuity);
  const matches = previous.flatMap(({ index, subjects }) => {
    const shared = [...visible.keys()].filter(key => subjects?.has(key));
    return shared.length ? [{ index, shared }] : [];
  });
  // Cover distinct characters and the set before adding a recent pose. Prefer
  // the earliest equally useful view to avoid accumulating changes of design.
  const remaining = new Set(visible.keys());
  const chosen = new Set<typeof matches[number]>();
  while (remaining.size && chosen.size < 3) {
    const score = (m: typeof matches[number]) => m.shared.filter(key => remaining.has(key)).length;
    const best = matches.reduce<typeof matches[number] | undefined>((a, b) => !a || score(b) > score(a) ? b : a, undefined);
    if (!best || !score(best)) break;
    chosen.add(best);
    for (const key of best.shared) remaining.delete(key);
  }
  const recent = matches[matches.length - 1];
  if (recent && chosen.size < 3) chosen.add(recent);
  return [...chosen].map(({ index, shared }) => ({
    index,
    label: shared.map(key => (key.startsWith("place:") ? "décor " : "personnage ") + visible.get(key)!.name).join(", "),
  }));
}

export function continuityNotes(drawings: Picture[], index: number) {
  const guide = drawings[index].continuity;
  if (!guide) return [];
  const details = new Map<string, string>();
  for (const drawing of drawings.slice(0, index + 1)) {
    if (!drawing.continuity || drawing.edit) continue;
    for (const [key, subject] of subjects(drawing.continuity)) {
      if (subject.appearance) details.set(key, subject.appearance);
    }
  }
  return [...subjects(guide)].map(([key, subject]) => [
    key.startsWith("place:") ? "Décor" : "Personnage", subject.name, details.get(key),
  ].filter(Boolean).join(" · "));
}
