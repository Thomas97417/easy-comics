import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import type { SeriesCardData } from "../comic-cards";
import "../comic-art.css";

type Artwork = Pick<SeriesCardData, "_id" | "title" | "cover">;

export function CreatorArt({ series }: { series: Artwork[] }) {
  const covers = series.filter((item): item is Artwork & { cover: string } => !!item.cover).slice(0, 3);
  if (!covers.length) return null;
  return (
    <div className="comic-art creator-art relative isolate flex aspect-[2.1] min-w-0 gap-1.5 px-[4%] sm:gap-2.5">
      {covers.map(({ _id, title, cover }) => (
        <Link
          key={_id} to="/series/$seriesId" params={{ seriesId: _id }}
          className="group relative min-w-0 flex-1 -skew-x-[9deg] overflow-hidden rounded-md border-2 border-brand-foreground bg-muted shadow-[3px_4px_0_var(--brand-foreground)] motion-safe:transition-transform motion-safe:hover:-translate-y-1"
          aria-label={`Voir la série ${title}`}
        >
          <img
            src={cover} alt="" decoding="async"
            className="absolute top-0 -left-[16%] h-full w-[132%] max-w-none skew-x-[9deg] object-cover object-[45%_center]"
          />
          <span className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-1 bg-linear-to-t from-black/95 to-transparent px-3 pt-10 pb-3 text-xs font-bold text-white opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 motion-safe:transition-opacity sm:text-sm">
            <span className="line-clamp-2 skew-x-[9deg] wrap-anywhere">{title}</span>
            <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 skew-x-[9deg]" />
          </span>
        </Link>
      ))}
    </div>
  );
}
