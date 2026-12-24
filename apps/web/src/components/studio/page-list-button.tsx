import { useEffect, useRef, useState } from "react";
import { CompactCount } from "@/components/compact-count";
import type { ComicPage } from "@/lib/comic/model";
import { flattenLayers } from "@/lib/comic/layer-stack";
import { cn } from "@/lib/utils";
import { ComicSurface } from "./comic-surface";

export type PageChange = "new" | "modified";

export function PageThumbnail({ page, className, previewWidth = 92 }: { page: ComicPage; className?: string; previewWidth?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const element = ref.current;
    if (!element || typeof IntersectionObserver === "undefined") {
      setVisible(true);
      return;
    }
    const observer = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      setVisible(true);
      observer.disconnect();
    }, { root: element.closest("ul, ol"), rootMargin: "100px 0px" });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  return (
    <span ref={ref} className={cn("flex h-[54px] w-[41px] shrink-0 items-center justify-center", className)}>
      {visible && (
        <ComicSurface
          page={page}
          previewWidth={previewWidth}
          className="max-h-full max-w-full border border-foreground/10 shadow-xs"
        />
      )}
    </span>
  );
}

export function PageListButton({ page, current, change, onSelect }: {
  page: ComicPage;
  current: boolean;
  change?: PageChange;
  onSelect: (id: string) => void;
}) {
  const layerCount = flattenLayers(page.layers).length;

  return (
    <button
      type="button"
      aria-current={current ? "page" : undefined}
      data-page-thumbnail={page.id}
      onClick={() => onSelect(page.id)}
      className="flex min-w-0 flex-1 cursor-pointer items-center gap-2.5 rounded-[9px] px-2 py-2 text-left focus-visible:outline-2 focus-visible:outline-ring"
    >
      <PageThumbnail page={page} />
      <span className="min-w-0">
        <span className={cn("block truncate text-xs font-semibold", current && "text-primary")}>
          {page.name}
        </span>
        {change ? (
          <span className="mt-1 block truncate text-[10px] font-semibold text-brand">
            {change === "new" ? "Nouvelle page" : <><span className="sr-only">Modifications </span>À valider</>}
          </span>
        ) : (
          <span className="mt-1 block text-[11px] text-muted-foreground">
            <CompactCount count={layerCount} /> {layerCount === 1 ? "calque" : "calques"}
          </span>
        )}
      </span>
    </button>
  );
}
