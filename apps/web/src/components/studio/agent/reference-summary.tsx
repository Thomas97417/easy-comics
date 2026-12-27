import { BookOpen, Globe2, Library, MessageSquareText, Paperclip, Waypoints, type LucideIcon } from "lucide-react";
import { storyGuideName } from "@my-better-t-app/backend/agent/cards";
import { comicPages } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import { visualSections } from "../script/series-guide/visual-cards";
import { referenceLists, type ReferencePreview, type ReferenceRow } from "./reference-preview";

type Item = {
  kind: ReferenceRow["kind"] | (typeof visualSections)[number]["kind"];
  Icon: LucideIcon;
  label: string;
  detail: string;
  names?: string[];
};

export function referenceSummary(preview: ReferencePreview) {
  const { included, once, count } = referenceLists(preview);
  const conversation: Item[] = [];
  const message: Item[] = [];

  for (const { kind } of included) {
    if (kind === "plan") {
      if (preview.sharing.editable) {
        conversation.push({ kind, Icon: Waypoints, label: "Trame", detail: "Trame · Cartes, liens et textes" });
        continue;
      }
      const parts = preview.plan.parts;
      const sources = parts.map(part => part.label).join(", ");
      const detail = "Extraits de la trame · " + sources;
      conversation.push({ kind, Icon: Waypoints, label: parts.length === 1 ? detail : "Extraits de la trame", detail });
    }
    if (kind === "memory") {
      const pages = comicPages(preview.story.length);
      const end = preview.wholeChapter && preview.story.at(-1)?.number;
      conversation.push({ kind, Icon: BookOpen, label: "Mémoire · " + pages,
        detail: "Mémoire narrative · " + pages + (end ? " · Fin du récit p. " + end : "") });
    }
    if (kind === "guide") {
      conversation.push({ kind, Icon: Globe2, label: storyGuideName, detail: storyGuideName + " · Texte entier" });
    }
  }
  for (const { kind, title, Icon } of visualSections) {
    const names = included.flatMap(row => row.kind === "card" && row.card.kind === kind ? [row.card.name] : []);
    if (names.length) conversation.push({ kind, Icon, names, label: title, detail: title + " · " + names.join(", ") });
  }
  for (const row of once) {
    const { kind } = row;
    if (kind === "recap") message.push({ kind, Icon: Library, label: "Récapitulatif", detail: "Récapitulatif de la série" });
    if (kind === "annotations") message.push({ kind, Icon: MessageSquareText, label: row.name, detail: row.name });
    if (kind === "file" && row.index === 0) {
      const files = preview.files.length;
      const label = once.length === 1 ? row.name : files === 1 ? "1 pièce jointe" : files + " pièces jointes";
      message.push({ kind, Icon: Paperclip, label, detail: preview.files.join(", ") });
    }
  }
  return { conversation, message, count };
}

export function ConversationChips({ items }: { items: Item[] }) {
  if (!items.length) return null;
  return (
    <span className="flex w-full flex-wrap items-center gap-1">
      {items.map(({ kind, Icon, label, names }) => (
        <span key={kind} className={cn(
          "inline-flex min-w-0 max-w-full items-center gap-1 rounded-md bg-muted px-1.5 py-1 text-[11px] leading-4 font-medium",
          items.length > 1 && names && "max-w-[calc(50%-0.125rem)]",
        )}>
          <Icon aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
          <span className="grid min-w-0 auto-cols-[minmax(0,max-content)] grid-flow-col">
            <span className="truncate">{names?.[0] ?? label}</span>
            {names?.[1] && <span className="truncate">, {names[1]}</span>}
          </span>
          {names && names.length > 2 && <span className="shrink-0 font-semibold text-muted-foreground">+{names.length - 2}</span>}
        </span>
      ))}
    </span>
  );
}

export function MessageExtras({ items }: { items: Item[] }) {
  if (!items.length) return null;
  return (
    <span className="flex w-full flex-wrap items-center gap-x-1.5 gap-y-1 text-[11px] font-medium">
      <span className="shrink-0 text-muted-foreground">Cet envoi uniquement</span>
      {items.map(({ kind, Icon, label }) => (
        <span key={kind} className={cn("inline-flex min-w-0 items-center gap-1", items.length === 1 && "flex-1")}>
          <Icon aria-hidden="true" className="size-3.5 shrink-0 text-primary" />
          <span className="truncate">{label}</span>
        </span>
      ))}
    </span>
  );
}
