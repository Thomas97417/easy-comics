import { useContext, useState } from "react";
import { Waypoints } from "lucide-react";
import { maxRequestLength, requestLength, requestWithAnnotations, type Annotation } from "@my-better-t-app/backend/agent/annotations";
import { Switch } from "@/components/ui/switch";
import { flattenLayers } from "@/lib/comic/layer-stack";
import type { Comic, ComicPage } from "@/lib/comic/model";
import { legacyPlan, planContext } from "@/lib/comic/story/context";
import { StoryStudio } from "./story-studio";

export function usePlanSharing(comic: Comic, page: ComicPage, notes: Annotation[], supported: boolean, seriesId?: string) {
  const studio = useContext(StoryStudio);
  const [enabled, setEnabled] = useState(true);
  const source = studio?.series;
  const series = source && !source.loading && source.seriesId === seriesId ?
    { plan: source.plan, title: source.series?.title, chapter: source.chapter } : undefined;
  if (!series?.plan.summary && !series?.plan.beats.length && !comic.scenario && !comic.plot?.beats.length &&
      !comic.pages.some(p => p.scene || flattenLayers(p.layers).some(l => l.kind === "bubble" && (l.speaker || l.secondSpeaker)))) return;
  function read(text: string) {
    const context = enabled ? planContext(comic, page, series, requestWithAnnotations(text, notes)) : undefined;
    const suffix = context && !supported ? legacyPlan(context, maxRequestLength - requestLength(text, notes)) : "";
    return { context: supported ? context : undefined, suffix };
  }
  return { enabled, setEnabled, read };
}

export type Sharing = NonNullable<ReturnType<typeof usePlanSharing>>;

export function SharedPlan({ sharing, text }: { sharing: Sharing; text: string }) {
  const { context, suffix } = sharing.read(text);
  const parts = [
    ["Série", context?.series], ["Chapitre", context?.chapter], ["Pages", context?.pages],
  ].filter(([, value]) => value);
  return (
    <div className="relative px-2.5 py-2">
      <details>
        <summary className="cursor-pointer pr-9 text-[11px] text-muted-foreground">
          <Waypoints className="mr-1 inline size-3.5 text-primary" />
          <span className="font-medium text-foreground">Trame</span>
          {" · "}{sharing.enabled ? suffix ? "Jointe au message" :
            parts.map(([label]) => label).join(", ") || "Aucun extrait joint" : "Désactivée"}
        </summary>
        <div className="studio-scroll-area mt-2 max-h-40 space-y-2 overflow-auto text-[11px] text-muted-foreground">
          {suffix ? <p className="whitespace-pre-wrap wrap-anywhere">{suffix.trim()}</p> : parts.length ? parts.map(([label, value]) => (
            <p key={label} className="whitespace-pre-wrap wrap-anywhere"><strong className="block text-foreground">{label}</strong>{value}</p>
          )) : "Les extraits du scénario sont choisis selon la demande. Les fiches et la mémoire se règlent séparément."}
        </div>
      </details>
      <Switch className="absolute top-2 right-2" aria-label="Joindre les extraits du scénario"
        checked={sharing.enabled} onCheckedChange={set => sharing.setEnabled(set)} />
    </div>
  );
}
