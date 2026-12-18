import { ImageOff } from "lucide-react";
import { useState, type CSSProperties, type ReactNode, type RefCallback } from "react";
import type { Publication } from "@/lib/comic/reader";

type Props = {
  page: Publication["pages"][number];
  index: number;
  title: string;
  turn?: (direction: -1 | 1) => void;
  trackView?: RefCallback<HTMLImageElement>;
};

export function ReaderSheet({ index, ratio, turn, children }: Pick<Props, "index" | "turn"> & {
  ratio: number;
  children: ReactNode;
}) {
  return (
    <div
      data-page={index} className="reader-sheet" style={{ "--ratio": ratio } as CSSProperties}
      onClick={turn ? (event) => {
        if ((window.visualViewport?.scale ?? 1) > 1) return;
        const { left, width } = event.currentTarget.getBoundingClientRect();
        turn(event.clientX < left + width / 2 ? -1 : 1);
      } : undefined}
    >
      {children}
    </div>
  );
}

export function ReaderPage({ page, index, title, turn, trackView }: Props) {
  const [failed, setFailed] = useState(false);
  const [ratio, setRatio] = useState<number>();
  const image = typeof page === "string" ? { src: page } : page;
  const alt = image && "alt" in image ? image.alt : `${title}, page ${index + 1}`;
  const size = image && "width" in image ? image.width / image.height : ratio;
  return (
    <ReaderSheet index={index} ratio={size ?? 5 / 7} turn={turn}>
      {image && !failed ? (
        <img
          ref={trackView}
          src={image.src} alt={alt} draggable={false}
          loading={trackView ? "eager" : "lazy"} fetchPriority={trackView ? "high" : "auto"}
          decoding="async" className="size-full object-contain select-none"
          onLoad={({ currentTarget }) => setRatio(currentTarget.naturalWidth / currentTarget.naturalHeight)}
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="grid size-full place-content-center justify-items-center gap-3 overflow-auto bg-card p-4 text-center text-sm text-muted-foreground">
          <ImageOff className="size-6" aria-hidden="true" />
          <p>Page {index + 1} indisponible.</p>
          {image && <p className="max-w-prose">{alt}</p>}
        </div>
      )}
    </ReaderSheet>
  );
}
