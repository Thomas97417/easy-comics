import { ArrowUpRight, Waypoints } from "lucide-react";
import type { ReactNode } from "react";
import { useResizeMeasurement } from "@/hooks/use-resize-measurement";
import { useDraftValue } from "@/hooks/use-draft-value";
import { cn } from "@/lib/utils";
import { useStudioAgent } from "../../agent/studio-agent";
import { useStory } from "../story-studio";
import { SeriesLibrary } from "./series-library";

const wideEnough = (element: HTMLDivElement) => (element.clientWidth || window.innerWidth) >= 1024;

export function SeriesBoard({ children }: { children: ReactNode }) {
  const { references, seriesSection, show } = useStory();
  const preview = useDraftValue(references);
  const { isAuthenticated } = useStudioAgent();
  // Ouvrir d’abord les cartes sur mobile, sauf si un raccourci vise un repère précis.
  const [ref, wide] = useResizeMeasurement(wideEnough, false);
  const section = seriesSection ?? (wide && isAuthenticated ? "story" : "closed");
  const open = section !== "closed";

  return (
    <div ref={ref} className="flex min-h-0 flex-1 flex-col @min-[1024px]/script:flex-row">
      <SeriesLibrary section={section} preview={preview} />
      <div className={cn("flex min-h-0 min-w-0 flex-1 flex-col", open && "@max-[1024px]/script:hidden")}>
        <div className="flex h-11 shrink-0 items-center gap-2 border-b bg-card px-3 @min-[640px]/script:px-4">
          <Waypoints aria-hidden="true" className="size-5 shrink-0 text-primary" />
          <h3 className="shrink-0 text-sm font-semibold">Intrigue de la série</h3>
          <span className="min-w-0 truncate text-muted-foreground @max-[640px]/script:hidden">Place les événements par chapitre.</span>
          {preview && <button type="button" onClick={() => show("references")}
            className="ml-auto inline-flex shrink-0 items-center gap-1 font-medium text-primary hover:underline">
            {preview.sharing.editable ? preview.plan.enabled ? "Trame partagée avec l’IA" : "Trame désactivée" :
              preview.plan.parts.some(part => part.id === "series") ? "Extrait joint à l’IA" :
              preview.plan.enabled ? "Aucun extrait joint" : "Extraits désactivés"} <ArrowUpRight className="size-3.5" />
          </button>}
        </div>
        {children}
      </div>
    </div>
  );
}
