import type { SeriesTag } from "@my-better-t-app/backend/series-tags";
import { Tags } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { SelectedSeriesTags } from "../series/selected-series-tags";
import { SeriesTagBrowser } from "../series/series-tag-browser";
import { SeriesTagDialog } from "../series/series-tag-picker";

type Props = { tags: SeriesTag[]; onChange: (tags: SeriesTag[]) => void };
const description = "Les séries doivent avoir tous les tags choisis.";

export function SeriesTagPanel({ tags, onChange, className }: Props & { className?: string }) {
  const column = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const element = column.current;
    if (!element) return;
    // La colonne garde sa hauteur même avec peu de résultats. Quand son bas
    // arrive à l’écran, réduire le panneau plutôt que laisser son titre remonter.
    const fitPanel = () => {
      const bottom = Math.min(element.getBoundingClientRect().bottom, window.innerHeight);
      element.style.setProperty("--column-bottom", `${bottom}px`);
    };
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(fitPanel);
    observer?.observe(element);
    window.addEventListener("scroll", fitPanel, { passive: true });
    window.addEventListener("resize", fitPanel);
    fitPanel();
    return () => {
      observer?.disconnect();
      window.removeEventListener("scroll", fitPanel);
      window.removeEventListener("resize", fitPanel);
    };
  }, []);

  return (
    <div
      ref={column}
      className={cn("row-start-1 -mb-14 hidden min-h-(--panel-height) self-stretch [--panel-height:clamp(24rem,calc(100dvh-7rem),48rem)] lg:block", className)}
    >
      <aside
        aria-label="Filtrer les séries par tags"
        className="sticky top-5 flex h-(--panel-height) max-h-[calc(var(--column-bottom,100dvh)-1.25rem)] flex-col overflow-y-auto rounded-xl border bg-card px-4 pt-4 pb-2 [@media(max-height:35rem)]:pt-2"
      >
        <div className="mb-3 shrink-0">
          <div className="flex min-h-7 items-center justify-between gap-2">
            <h2 className="comic-type section-title text-[1.375rem]">Filtrer par tags</h2>
            {tags.length > 0 && (
              <Button type="button" variant="link" className="h-7 px-0 font-semibold" onClick={() => onChange([])}>
                Tout effacer
              </Button>
            )}
          </div>
          <p aria-live="polite" className="mt-1 text-xs leading-5 text-muted-foreground [@media(max-height:35rem)]:sr-only">
            {tags.length > 1 ? `Les séries doivent avoir ces ${tags.length} tags.` : description}
          </p>
          <SelectedSeriesTags value={tags} onChange={onChange} compact discover />
        </div>
        <SeriesTagBrowser value={tags} onChange={onChange} discover />
      </aside>
    </div>
  );
}

export function SeriesTagFilter({ tags, onChange }: Props) {
  return (
    <SeriesTagDialog
      value={tags} onChange={onChange} title="Filtrer par tags" description={description} confirm="Voir les séries" discover
      trigger={
        <Button
          aria-label="Filtrer les séries par tags" type="button" variant={tags.length ? "secondary" : "outline"}
          className="h-[2.875rem] gap-2 rounded-lg px-3 text-sm font-semibold lg:hidden @max-[32rem]:px-2 @max-[32rem]:text-[13px]"
        >
          <Tags aria-hidden="true" className="@max-[32rem]:hidden" />
          Tags
        </Button>
      }
    />
  );
}

export function ActiveSeriesTags({ tags, onChange }: Props) {
  return (
    <div className="mb-5 lg:hidden">
      <SelectedSeriesTags value={tags} onChange={onChange} discover />
    </div>
  );
}
