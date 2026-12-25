import {
  ArrowUpRight, BookOpen, Globe2, Library, MessageSquareText, MessagesSquare,
  Palette, Paperclip, Sparkles, UserRound, Waypoints,
} from "lucide-react";
import { DialogClose } from "@/components/ui/dialog";
import { comicPages } from "@/lib/comic/format";
import { SharedPlan } from "../script/agent-context";
import { useStory } from "../script/story-studio";
import { NarrativeMemory } from "./narrative-memory";
import { ReferenceCards } from "./reference-cards";
import type { ReferencePreview } from "./reference-preview";
import { SeriesRecap } from "./series-recap";

function Included({ preview }: { preview: ReferencePreview }) {
  const { openAgent } = useStory();
  const { title, pageName, plan, guide, activeCards, story, includeMemory, recap, files, annotationCount } = preview;
  const items = [
    { Icon: Globe2, label: guide?.enabled && guide.name + " · Texte entier" },
    { Icon: Waypoints, label: plan.parts.length && "Extraits · " + plan.parts.map(part => part.label).join(", ") },
    { Icon: BookOpen, label: includeMemory && story.length && "Mémoire · " + comicPages(story.length) },
    { Icon: Library, label: recap?.enabled && "Récapitulatif de la série" },
    ...activeCards.map(card => ({ Icon: card.kind === "character" ? UserRound : Palette, label: card.name })),
    { Icon: MessageSquareText, label: annotationCount && (annotationCount === 1 ? "1 annotation" : annotationCount + " annotations") },
    ...files.map(label => ({ Icon: Paperclip, label })),
  ].filter(item => item.label);

  return (
    <header className="space-y-3 border-b pb-5">
      <div className="flex min-w-0 flex-wrap items-center justify-between gap-x-4 gap-y-1">
        <h3 className="flex items-center gap-2 text-base font-semibold">
          <Sparkles aria-hidden="true" className="size-4 text-primary" /> Avec votre prochain message
        </h3>
        <DialogClose aria-label={"Ouvrir la conversation · " + title} title={"Ouvrir la conversation · " + title}
          className="flex min-w-0 cursor-pointer items-center gap-1.5 rounded-sm font-medium text-muted-foreground hover:text-primary hover:underline"
          onClick={() => openAgent()}>
          <MessagesSquare aria-hidden="true" className="size-4 shrink-0" />
          <span className="truncate">{title}</span>
          <ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0" />
        </DialogClose>
      </div>
      <div aria-live="polite">
        {items.length ? (
          <ul aria-label="Références jointes au prochain message" className="flex flex-wrap gap-1.5">
            {items.map(({ Icon, label }, index) => (
              <li key={index} className="inline-flex max-w-full items-center gap-1.5 rounded-md bg-accent px-2 py-1 font-medium text-accent-foreground">
                <Icon aria-hidden="true" className="size-3.5 shrink-0" />
                <span className="wrap-anywhere">{label}</span>
              </li>
            ))}
          </ul>
        ) : <p className="font-medium">Aucune référence supplémentaire.</p>}
      </div>
      <p className="wrap-anywhere text-muted-foreground">
        L’agent reçoit aussi les échanges récents, la liste des pages et les informations sur les calques de « {pageName} », textes compris.
      </p>
    </header>
  );
}

export function References({ preview }: { preview: ReferencePreview }) {
  const { draftKey, story, memory, includeMemory, onMemoryChange, busy, sharing, plan, recap, request } = preview;
  return (
    <div className="studio-scroll-area min-h-0 flex-1 overflow-y-auto overscroll-contain bg-muted/25">
      <div className="mx-auto max-w-5xl space-y-5 px-4 py-5 sm:px-7 sm:py-7 lg:space-y-6">
        <Included preview={preview} />
        <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:gap-10">
          <section className="min-w-0 space-y-3">
            <div>
              <h3 className="text-sm font-semibold">Récit et dialogues</h3>
              <p className="mt-1 leading-4 text-pretty text-muted-foreground md:min-h-8">
                La trame décrit ce que vous prévoyez. La mémoire reprend ce qui figure déjà sur vos planches.
              </p>
            </div>
            <SharedPlan sharing={sharing} plan={plan} busy={busy} />
            <NarrativeMemory draftKey={draftKey} story={story} memory={memory} request={request}
              enabled={includeMemory} onEnabledChange={onMemoryChange} busy={busy} />
            {recap && <SeriesRecap recap={recap} busy={busy} />}
          </section>
          <ReferenceCards preview={preview} />
        </div>
      </div>
    </div>
  );
}
