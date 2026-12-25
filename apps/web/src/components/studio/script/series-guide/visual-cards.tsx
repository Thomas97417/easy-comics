import { Palette, UserRound } from "lucide-react";
import { SavedImage } from "../../agent/thumbnail";
import type { Card } from "../../agent/types";

export const visualSections = [
  {
    kind: "character", title: "Personnages", Icon: UserRound, add: "Ajouter un personnage",
    hint: "Décrivez l’apparence, la tenue et les signes distinctifs de chaque personnage.",
    empty: "Aucun personnage",
  },
  {
    kind: "style", title: "Styles", Icon: Palette, add: "Ajouter un style",
    hint: "Précisez le trait, les couleurs et la lumière pour garder un style cohérent entre les planches.",
    empty: "Aucun style",
  },
] as const;

export type VisualSection = (typeof visualSections)[number];

export function CardThumbnail({ card, draftKey }: { card: Card; draftKey: string }) {
  const Icon = card.kind === "character" ? UserRound : Palette;
  return card.image ? (
    <SavedImage draftKey={card.draftKey ?? draftKey} file={card.image} alt="" className="size-10" />
  ) : (
    <span className="grid size-10 shrink-0 place-items-center rounded-md border bg-muted text-muted-foreground">
      <Icon aria-hidden="true" className="size-4" />
    </span>
  );
}
