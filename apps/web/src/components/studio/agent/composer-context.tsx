import { useContext, useLayoutEffect } from "react";
import { BookOpen, BookOpenCheck, ChevronRight, FileText } from "lucide-react";
import { comicPages } from "@/lib/comic/format";
import { StoryStudio } from "../script/story-studio";
import { ActionTooltip } from "./action-tooltip";
import type { ReferencePreview } from "./reference-preview";

export function ComposerContext({ id, preview }: { id: string; preview: ReferencePreview }) {
  const studio = useContext(StoryStudio);
  const target = preview.selected && studio?.references;
  // Seul le fil sélectionné alimente l’onglet, même si le panneau IA est replié.
  useLayoutEffect(() => {
    if (!target) return;
    target.onChange(preview);
    return () => target.onChange(null);
  }, [target, preview]);
  const { pageName, plan, includeMemory, story, guide, cards, activeCards: active, recap } = preview;
  const pages = includeMemory && story.length;
  const summary = [
    guide?.enabled && guide.name,
    plan.parts.length && "Extraits de la trame",
    active.length && (active.length === 1 ? "1 fiche" : active.length + " fiches"),
    pages && "Mémoire (" + comicPages(story.length) + ")",
    recap?.enabled && "Récapitulatif",
  ].filter(Boolean).join(" · ");
  const Book = summary ? BookOpenCheck : BookOpen;
  const memory = includeMemory
    ? "Mémoire narrative activée · " + (pages ? comicPages(story.length) : "Aucune page à inclure")
    : "Mémoire narrative désactivée";
  const count = active.length === 1 ? "1 fiche active" : active.length ? active.length + " fiches actives" : "Aucune fiche active";
  const excerpts = plan.parts.length ? "Extraits · " + plan.parts.map(part => part.label).join(", ") :
    plan.enabled ? "Aucun extrait joint" : "Extraits désactivés";
  const universe = guide && guide.name + (guide.enabled ? " · Texte entier joint" : " · Non joint");
  const label = ["Références", cards.length && count, memory, universe, excerpts, recap?.enabled && "Récapitulatif"].filter(Boolean).join(" · ");

  return (
    <ActionTooltip description={
      <span className="grid gap-1">
        <strong>Gérer les références dans Trame</strong>
        {universe && <span>{universe}</span>}
        <span>{excerpts}</span>
        <span>{memory}</span>
        {!!cards.length && <span className="line-clamp-3 wrap-anywhere">{active.length ? "Fiches · " + active.map(card => card.name).join(", ") : count}</span>}
        {recap?.enabled && <span>Récapitulatif joint</span>}
      </span>
    }>
      <button type="button" aria-label={label} aria-haspopup="dialog"
        onClick={event => {
          event.currentTarget.focus({ preventScroll: true });
          studio?.openReferences();
        }}
        className="group -mx-1 mb-1.5 flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1 rounded-md p-1 text-left text-xs leading-4 hover:bg-muted">
        <span id={id} className="flex min-w-0 flex-1 items-center gap-1.5">
          <FileText aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
          <span className="truncate font-semibold" title={pageName}>{pageName}</span>
        </span>
        <span className="flex items-center gap-1 font-medium text-primary group-hover:underline">
          <Book aria-hidden="true" className="size-3.5" /> Références <ChevronRight className="size-3.5" />
        </span>
        {summary && <span className="w-full text-[11px] text-muted-foreground">{summary}</span>}
      </button>
    </ActionTooltip>
  );
}
