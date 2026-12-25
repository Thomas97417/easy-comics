import { ArrowUpRight, Globe2, Plus } from "lucide-react";
import { maxVisualCards, storyGuideName } from "@my-better-t-app/backend/agent/cards";
import { useDraftValue } from "@/hooks/use-draft-value";
import { visualSections } from "../script/series-guide/visual-cards";
import { useStory } from "../script/story-studio";
import type { ReferencePreview } from "./reference-preview";

export function ReferenceCards({ preview, allIncluded }: { preview: ReferencePreview; allIncluded: boolean }) {
  const { series, cards, guide } = preview;
  const { openSection, guideDraft } = useStory();
  const draft = useDraftValue(guideDraft);
  const full = cards.length >= maxVisualCards;
  const missing = [
    ...(!guide ? [{
      kind: "story" as const, title: storyGuideName, Icon: Globe2,
      hint: draft ? "Brouillon non enregistré" : "Cadre, règles du monde et ton du récit",
      link: draft ? "Reprendre dans Série" : "Écrire dans Série",
    }] : []),
    ...visualSections.filter(({ kind }) => !full && !cards.some(card => card.kind === kind)).map(({ kind, title, Icon }) => ({
      kind, title, Icon, link: "Ouvrir dans Série",
      hint: kind === "character" ? "Visage, tenue et signes distinctifs" : "Trait, couleurs et ambiance",
    })),
  ];
  const manage = visualSections.filter(({ kind }) => !missing.some(item => item.kind === kind));
  return (
    <div className="space-y-3">
      {allIncluded && !missing.length && (
        <p className="text-muted-foreground">Toutes les références disponibles sont jointes.</p>
      )}
      {missing.length > 0 && (
        <section aria-label="À créer dans Série" className="space-y-2">
          <h4 className="font-semibold text-muted-foreground">À créer dans Série</h4>
          <div className="divide-y rounded-xl border bg-card">
            {missing.map(({ kind, title, Icon, hint, link }) => (
              <button key={kind} type="button" onClick={() => openSection(kind)} data-target={kind}
                aria-label={link + " · " + title}
                className="group flex w-full cursor-pointer items-center gap-3 p-3 text-left first:rounded-t-xl last:rounded-b-xl hover:bg-muted/60 focus-visible:-outline-offset-2 sm:px-4">
                <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                  <Icon className="size-4.5" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block text-[13px] font-semibold">{title}</span>
                  <span className="block text-pretty leading-4 text-muted-foreground">{hint}</span>
                </span>
                <Plus className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" />
              </button>
            ))}
          </div>
        </section>
      )}
      {manage.length > 0 && (
        <section className="space-y-2">
          <div className="flex flex-wrap items-center gap-x-1.5 font-medium text-muted-foreground">
            <h4>{series ? "Repères de la série" : "Gérer dans Série"}</h4>
            {series && <span className="truncate">« {series.title} »</span>}
          </div>
          <div className="flex flex-wrap gap-2">
            {manage.map(({ title, Icon, kind }) => (
              <button type="button" key={kind} aria-label={"Ouvrir dans Série · " + title} onClick={() => openSection(kind)}
                data-target={kind}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border bg-card px-2.5 py-2 font-medium hover:bg-muted">
                <Icon className="size-3.5" /> {title} <ArrowUpRight className="size-3.5 text-muted-foreground" />
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
