import type { FunctionReturnType } from "convex/server";
import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { Memory, Story } from "@/lib/comic/agent/narrative";
import type { Sharing } from "../script/agent-context";
import type { Card, Conversation } from "./types";

export type PreviousEpisodes = FunctionReturnType<typeof api.comicSeries.previousEpisodes>;

export type ReferenceSources = {
  selected: boolean;
  title: string;
  draftKey: string;
  series?: Conversation["series"];
  guide?: Card;
  cards: Card[];
  activeCards: Card[];
  onCardChange: (card: Card, enabled: boolean) => void;
  selection?: Blob | string;
  story: Story;
  wholeChapter?: boolean;
  memory: Memory;
  includeMemory: boolean;
  onMemoryChange: (enabled: boolean) => void;
  sharing: Sharing;
  extraImages: number;
};

export type ReferencePreview = ReferenceSources & {
  busy?: boolean;
  pageName: string;
  request: string;
  annotationCount: number;
  files: string[];
  plan: ReturnType<Sharing["read"]>;
  recap?: {
    previous: NonNullable<PreviousEpisodes>;
    enabled: boolean;
    available: boolean;
    onChange: (enabled: boolean) => void;
  };
};

export type ReferenceRow =
  | { kind: "plan" | "memory" | "guide" }
  | { kind: "card"; card: Card }
  | { kind: "recap"; recap: NonNullable<ReferencePreview["recap"]> }
  | { kind: "annotations"; name: string }
  | { kind: "file"; name: string; index: number };

// Le bouton et l’onglet suivent le contenu de la demande, y compris quand
// une option est activée mais ne trouve rien à joindre.
export function referenceLists(preview: ReferencePreview) {
  const { plan, sharing, story, includeMemory, guide, cards, recap, files, annotationCount } = preview;
  const included: ReferenceRow[] = [];
  const available: ReferenceRow[] = [];
  const waiting: ReferenceRow[] = [];
  const once: ReferenceRow[] = [];

  const excerpts = sharing.editable ? plan.enabled ? included : available
    : plan.parts.length ? included : !plan.enabled && sharing.available ? available : waiting;
  excerpts.push({ kind: "plan" });
  const memory = !story.length ? waiting : includeMemory ? included : available;
  memory.push({ kind: "memory" });
  if (guide) (guide.enabled ? included : available).push({ kind: "guide" });
  for (const card of cards) {
    (card.enabled ? included : available).push({ kind: "card", card });
  }
  if (recap) {
    const group = recap.enabled ? once : recap.available ? available : waiting;
    group.push({ kind: "recap", recap });
  }
  if (annotationCount) once.push({
    kind: "annotations", name: annotationCount === 1 ? "1 annotation" : annotationCount + " annotations",
  });
  files.forEach((name, index) => once.push({ kind: "file", name, index }));
  return { included, once, available, waiting, count: included.length + once.length };
}
