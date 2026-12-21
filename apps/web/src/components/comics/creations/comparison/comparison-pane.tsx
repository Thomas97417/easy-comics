import type { CSSProperties, ReactNode, RefCallback } from "react";
import { ComicSurface } from "@/components/studio/comic-surface";
import { SequenceStrip } from "@/components/studio/sequence-strip";
import type { Comic } from "@/lib/comic/model";
import { cn } from "@/lib/utils";
import { ComicLoading } from "../../comic-layout";
import { ReaderPage, ReaderSheet } from "../../reader/reader-page";
import { readerPanHandlers } from "../../reader/use-reader-input";
import "../../reader/reader.css";

type Source = Comic | { title: string; images: (string | null)[]; webtoon?: boolean };

function Pages({ source, index }: { source: Source; index: number }) {
  if ("images" in source) {
    const image = (i: number) => (
      <ReaderPage key={i} page={source.images[i]} index={i} title={source.title} />
    );
    return source.webtoon ? source.images.map((_, i) => image(i)) : image(index);
  }
  if (source.webtoon) return <SequenceStrip pages={source.pages} />;
  const page = source.pages[index];
  return (
    <ReaderSheet index={index} ratio={page.width / page.height}>
      <ComicSurface page={page} label={`Aperçu · ${page.name}`} className="block size-full" />
    </ReaderSheet>
  );
}

export type ComparisonSide = {
  source?: Source;
  label: string;
  error?: ReactNode;
};

type Props = ComparisonSide & {
  index: number;
  zoom: number;
  viewport: RefCallback<HTMLDivElement>;
};

function PaneContent({ source, error, index, zoom, viewport }: Props) {
  if (error) return error;
  if (!source) return <ComicLoading label="Chargement des planches…" />;
  const pages = "images" in source ? source.images : source.pages;
  if (index >= pages.length) return <p className="text-sm text-muted-foreground">Page {index + 1} absente de cette version.</p>;
  return (
    <div className={source.webtoon
      ? "aspect-[9/19.5] w-[min(100cqw,46.15cqh,390px)] overflow-hidden bg-background shadow-xl sm:rounded-2xl sm:border-4 sm:border-foreground"
      : "size-full"}>
      <div ref={viewport} tabIndex={0} data-sequence-viewport={source.webtoon ? "" : undefined}
        className={cn("reader-viewport overscroll-contain select-none", zoom > 100 && "cursor-grab active:cursor-grabbing")}
        {...readerPanHandlers(zoom)}>
        <div className="reader-sheets" data-mode={source.webtoon ? "scroll" : "page"}
          style={{ "--scale": zoom / 100 } as CSSProperties}>
          <Pages source={source} index={index} />
        </div>
      </div>
    </div>
  );
}

export function ComparisonPane(props: Props) {
  return (
    <section aria-label={props.label} data-webtoon={props.source?.webtoon || undefined}
      className="flex min-h-0 min-w-0 items-center justify-center bg-surround p-2 text-center [container-type:size] sm:p-4">
      <PaneContent {...props} />
    </section>
  );
}
