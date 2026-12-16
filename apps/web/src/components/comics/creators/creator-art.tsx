import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { cn } from "@/lib/utils";
import type { SeriesCardData } from "../comic-cards";
import "../comic-art.css";

type Artwork = Pick<SeriesCardData, "_id" | "title" | "cover">;

export function CreatorArt({ series, featured = false }: { series: Artwork[]; featured?: boolean }) {
  const covers = series.filter((item): item is Artwork & { cover: string } => !!item.cover).slice(0, 3);
  if (!covers.length) return null;
  return (
    <div className={featured
      ? "absolute inset-y-0 -inset-x-[7.5%] flex -skew-x-[8deg] gap-1 bg-[#141413] sm:gap-1.5"
      : "comic-art creator-art relative isolate flex aspect-[2.1] min-w-0 gap-1.5 px-[4%] sm:gap-2.5"}>
      {covers.map(({ _id, title, cover }) => (
        <Link
          key={_id} to="/series/$seriesId" params={{ seriesId: _id }}
          className={cn(
            "group relative min-w-0 flex-1 overflow-hidden bg-muted",
            featured
              ? "first:flex-[1.2] last:flex-[1.2] focus-visible:-outline-offset-4"
              : "-skew-x-[9deg] rounded-md border-2 border-brand-foreground shadow-[3px_4px_0_var(--brand-foreground)] motion-safe:transition-transform motion-safe:hover:-translate-y-1",
          )}
          aria-label={`Voir la série ${title}`}
        >
          <img
            src={cover} alt="" decoding="async"
            className={cn(
              "absolute top-0 h-full max-w-none object-cover",
              featured ? "-left-[23%] w-[146%] skew-x-[8deg] group-first:-left-[10%] group-last:-right-[10%] group-last:left-auto motion-safe:transition-transform motion-safe:duration-300 motion-safe:group-hover:scale-105"
                : "-left-[16%] w-[132%] skew-x-[9deg] object-[45%_center]",
            )}
          />
          <span className={cn(
            "absolute inset-x-0 flex justify-between gap-1 from-black/95 to-transparent text-xs font-bold text-white opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 motion-safe:transition-opacity sm:text-sm",
            featured ? "top-0 items-start bg-linear-to-b px-[10%] pt-4 pb-10 group-first:pl-[18%] group-last:pr-[40%]"
              : "bottom-0 items-end bg-linear-to-t px-3 pt-10 pb-3",
          )}>
            <span className="line-clamp-2 skew-x-[9deg] wrap-anywhere">{title}</span>
            <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 skew-x-[9deg]" />
          </span>
        </Link>
      ))}
    </div>
  );
}
