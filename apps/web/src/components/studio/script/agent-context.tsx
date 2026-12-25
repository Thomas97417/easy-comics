import { useContext, useState } from "react";
import { ArrowUpRight, ChevronRight, Waypoints } from "lucide-react";
import { maxRequestLength, requestLength, requestWithAnnotations, type Annotation } from "@my-better-t-app/backend/agent/annotations";
import { flattenLayers } from "@/lib/comic/layer-stack";
import type { Comic, ComicPage } from "@/lib/comic/model";
import { legacyPlan, planContext } from "@/lib/comic/story/context";
import { ReferenceSection } from "../agent/reference-section";
import type { Conversation } from "../agent/types";
import type { useAgentSettings } from "../agent/use-agent-settings";
import { StoryStudio, useStory } from "./story-studio";

export function usePlanSharing(
  comic: Comic, page: ComicPage, notes: Annotation[], thread: Conversation, change: ReturnType<typeof useAgentSettings>,
) {
  const studio = useContext(StoryStudio);
  const { supportsStoryPlan: supported, supportsStoryPlanSettings: persistent } = thread;
  const seriesId = thread.series?.id;
  // Les anciens serveurs refusent les réglages inconnus. Garder alors le choix dans le fil ouvert.
  const [local, setLocal] = useState(true);
  const enabled = persistent ? thread.settings.includeStoryPlan !== false : local;
  function setEnabled(includeStoryPlan: boolean) {
    if (persistent) change({ includeStoryPlan });
    else setLocal(includeStoryPlan);
  }
  const source = studio?.series;
  const series = source && !source.loading && source.seriesId === seriesId ?
    { plan: source.plan, title: source.series?.title, chapter: source.chapter } : undefined;
  const available = !!(series?.plan.summary || series?.plan.beats.length || comic.scenario || comic.plot?.beats.length ||
    comic.pages.some(p => p.scene || flattenLayers(p.layers).some(l => l.kind === "bubble" && (l.speaker || l.secondSpeaker))));

  function read(text: string) {
    const context = enabled && available ? planContext(comic, page, series, requestWithAnnotations(text, notes)) : undefined;
    const suffix = context && !supported ? legacyPlan(context, maxRequestLength - requestLength(text, notes)) : "";
    const tooLong = !!context && !supported && !suffix;
    const parts = !context || tooLong ? [] : [
      { id: "series", label: "Série", text: context.series },
      { id: "chapter", label: "Chapitre", text: context.chapter },
      { id: "pages", label: "Pages et dialogues", text: context.pages },
    ] as const;
    return { context: supported ? context : undefined, suffix, parts: parts.filter(part => part.text), tooLong, enabled };
  }
  return { available, setEnabled, read };
}

export type Sharing = ReturnType<typeof usePlanSharing>;

export function SharedPlan({ sharing, plan, busy }: { sharing: Sharing; plan: ReturnType<Sharing["read"]>; busy?: boolean }) {
  const { show } = useStory();
  const { enabled, parts, suffix, tooLong } = plan;
  const included = parts.length > 0;
  return (
    <ReferenceSection icon={Waypoints} title="Extraits de la trame" action="Joindre les extraits de la trame"
      detail={included ? parts.map(part => part.label).join(" · ") : enabled ? "Aucun extrait joint" : "Désactivés"}
      enabled={enabled} included={included} disabled={busy} onChange={sharing.setEnabled}>
      <div className="space-y-2 border-t p-3">
        <p className="text-pretty text-muted-foreground">
          {tooLong ? "Le message est trop long pour y ajouter les extraits." :
            !sharing.available ? "Ajoutez des cartes ou des notes pour donner à l’agent le fil de votre histoire." :
            enabled && !included ? "Citez une page, un personnage ou un chapitre dans votre message pour cibler les extraits." :
            "Les extraits sont choisis selon votre demande, la page active et les liens entre les cartes."}
        </p>
        {!sharing.available && (
          <button type="button" className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
            onClick={() => show("chapter")}>Écrire la trame du chapitre <ArrowUpRight className="size-3.5" /></button>
        )}
        {included && (
          <details className="group">
            <summary className="flex cursor-pointer list-none items-center gap-1.5 font-medium text-primary [&::-webkit-details-marker]:hidden">
              <ChevronRight className="size-3.5 group-open:rotate-90" />
              {suffix ? "Voir le texte ajouté au message" : "Voir les extraits joints"}
            </summary>
            <div className="studio-scroll-area mt-2 max-h-64 space-y-3 overflow-y-auto rounded-lg bg-muted/60 p-3 leading-5 whitespace-pre-wrap wrap-anywhere">
              {suffix ? <p>{suffix.trim()}</p> : parts.map(({ id, label, text }) => (
                <div key={id}>
                  <button type="button" className="mb-1 flex items-center gap-1 font-semibold hover:text-primary"
                    onClick={() => show(id)}>{label} <ArrowUpRight className="size-3.5" /></button>
                  <p>{text}</p>
                </div>
              ))}
            </div>
          </details>
        )}
      </div>
    </ReferenceSection>
  );
}
