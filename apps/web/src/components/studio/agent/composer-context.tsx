import { useContext, useLayoutEffect, useState } from "react";
import { BookOpen, BookOpenCheck, ChevronDown } from "lucide-react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { comicPages } from "@/lib/comic/format";
import { readLocalValue, writeLocalValue } from "@/lib/local-storage";
import { cn } from "@/lib/utils";
import { StoryStudio } from "../script/story-studio";
import { IconButton } from "../studio-controls";
import { ActionTooltip } from "./action-tooltip";
import type { ReferencePreview } from "./reference-preview";
import { ConversationChips, MessageExtras, referenceSummary } from "./reference-summary";

const summaryKey = "trame:agent:reference-summary";

function referenceLabel(preview: ReferencePreview, summary: ReturnType<typeof referenceSummary>) {
  const { cards, activeCards, includeMemory, story, plan } = preview;
  const { conversation, message, count } = summary;
  const active = activeCards.length;
  const sheets = active === 1 ? "1 fiche active" : active ? active + " fiches actives" : "Aucune fiche active";
  const memory = includeMemory
    ? "Mémoire narrative activée · " + (story.length ? comicPages(story.length) : "Aucune page à inclure")
    : "Mémoire narrative désactivée";
  return [
    "Références", cards.length && sheets, memory, !plan.enabled && (preview.sharing.editable ? "Trame désactivée" : "Extraits désactivés"),
    count === 0 ? "Contexte seul" : count === 1 ? "1 référence jointe" : count + " références jointes",
    ...conversation.filter(item => item.kind !== "memory").map(item => item.detail),
    message.length && "Pour ce message uniquement", ...message.map(item => item.detail),
    "Toujours inclus · Échanges récents, liste des pages, calques et textes de " + preview.pageName,
  ].filter(Boolean).join(" · ");
}

export function ComposerContext({ id, preview }: { id: string; preview: ReferencePreview }) {
  const studio = useContext(StoryStudio);
  const target = preview.selected && studio?.references;
  // Seul le fil sélectionné alimente l’onglet, même si le panneau IA est replié.
  useLayoutEffect(() => {
    if (!target) return;
    target.onChange(preview);
    return () => target.onChange(null);
  }, [target, preview]);

  const [expanded, setExpanded] = useState(false);
  // Les conversations déjà visitées restent montées. Relire le choix en revenant sur un fil.
  useLayoutEffect(() => {
    if (!preview.selected) return;
    const saved = readLocalValue(summaryKey);
    if (saved !== null) setExpanded(saved === "expanded");
  }, [preview.selected]);

  function changeVisibility(open: boolean) {
    setExpanded(open);
    writeLocalValue(summaryKey, open ? "expanded" : "collapsed");
  }

  const summary = referenceSummary(preview);
  const { conversation, message, count } = summary;
  const Book = count ? BookOpenCheck : BookOpen;
  return (
    <Collapsible open={expanded} onOpenChange={changeVisibility} className="relative -mx-1.5 mb-1.5 min-w-0 shrink-0">
      <ActionTooltip className="max-w-[min(22rem,calc(100vw-1rem))]" description={
        <span className="studio-scroll-area grid max-h-[calc(var(--available-height)-0.75rem)] min-w-0 gap-1 overflow-y-auto overscroll-contain wrap-anywhere">
          {conversation.length > 0 && <strong>Pour cette conversation</strong>}
          {conversation.map(item => <span key={item.kind}>{item.detail}</span>)}
          {message.length > 0 && <strong>Pour ce message uniquement</strong>}
          {message.map(item => <span key={item.kind}>{item.detail}</span>)}
          {count === 0 && <span>Ajoutez des références dans Trame.</span>}
          <strong>Toujours inclus</strong>
          <span>Échanges récents, liste des pages, calques et textes de « {preview.pageName} »</span>
        </span>
      }>
        <button type="button" aria-label={referenceLabel(preview, summary)} aria-haspopup="dialog"
          onClick={event => {
            event.currentTarget.focus({ preventScroll: true });
            studio?.openReferences();
          }}
          className="group flex w-full min-w-0 cursor-pointer flex-col rounded-lg px-1.5 text-left text-xs leading-4 hover:bg-muted/50 focus-visible:outline-2 focus-visible:outline-ring">
          <span className="flex min-h-8 w-full min-w-0 items-center gap-1.5 pr-8 font-semibold">
            <Book aria-hidden="true" className={cn("size-4 shrink-0", count ? "text-primary" : "text-muted-foreground")} />
            {count ? "Références jointes" : "Références"}
            <span className={cn("rounded-md px-1.5 py-0.5 text-[11px] leading-3 tabular-nums",
              count ? "bg-accent text-accent-foreground" : "bg-muted text-muted-foreground")}>{count}</span>
            <span className="ml-auto border-r pr-3 font-medium text-primary group-hover:underline">
              {count ? "Gérer" : "Ajouter"}
            </span>
          </span>
          <CollapsibleContent keepMounted render={<span />} className="flex w-full min-w-0 flex-col gap-1.5 pb-1">
            <ConversationChips items={conversation} />
            <MessageExtras items={message} />
            <span className="w-full truncate text-[11px] text-muted-foreground">
              <span className="font-semibold">Inclus</span> · Échanges, pages, calques et textes (<span id={id} className="font-medium">{preview.pageName}</span>)
            </span>
          </CollapsibleContent>
        </button>
      </ActionTooltip>
      <CollapsibleTrigger
        render={<IconButton label={expanded ? "Replier l’aperçu des références" : "Déplier l’aperçu des références"} />}
        className="group absolute top-0 right-0 size-8">
        <ChevronDown aria-hidden="true" className="size-4 group-aria-expanded:rotate-180 motion-safe:transition-transform" />
      </CollapsibleTrigger>
    </Collapsible>
  );
}
