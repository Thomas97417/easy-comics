import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { useId, useState } from "react";
import { cn } from "@/lib/utils";
import type { PublicationCardData } from "../comic-cards";
import "../comic-art.css";

type Props = { cover: string; title: string; chapters: PublicationCardData[] };
type Preview = PublicationCardData & { cover: string };
const frame = "rounded-md border-2 border-brand-foreground bg-muted shadow-[3px_4px_0_var(--brand-foreground)]";

function ChapterPanel({ chapter }: { chapter: Preview }) {
  const number = chapter.series?.chapter;
  return (
    <Link
      to="/publications/$publicationId" params={{ publicationId: chapter._id }}
      aria-label={number ? `Lire le chapitre ${number} · ${chapter.title}` : `Lire ${chapter.title}`}
      className={cn(
        frame, "group relative min-h-0 flex-1 overflow-hidden motion-safe:transition-transform motion-safe:hover:translate-x-1",
      )}
    >
      <img src={chapter.cover} alt="" decoding="async" className="absolute inset-y-0 -left-[10%] h-full w-[120%] max-w-none skew-x-[9deg] object-cover" />
      <span className="absolute inset-x-0 bottom-0 flex items-end justify-end gap-2 bg-linear-to-t from-black/95 to-transparent pt-8 pr-3 pb-2 pl-[26%] text-xs font-bold text-white opacity-0 group-hover:opacity-100 group-focus-visible:opacity-100 motion-safe:transition-opacity sm:text-sm">
        <span className="line-clamp-1 skew-x-[9deg] wrap-anywhere">{chapter.title}</span>
        <ArrowUpRight aria-hidden="true" className="size-4 shrink-0 skew-x-[9deg]" />
      </span>
    </Link>
  );
}

export function SeriesArt({ cover, title, chapters }: Props) {
  const clip = useId();
  const [portrait, setPortrait] = useState(false);
  const seen = new Set([cover]);
  const previews: Preview[] = [];
  for (const chapter of chapters) {
    const original = chapter.featureCover ?? chapter.cover;
    if (!chapter.cover || !original || seen.has(original)) continue;
    seen.add(original);
    previews.push({ ...chapter, cover: chapter.cover });
    if (previews.length === 2) break;
  }
  const panorama = !previews.length && !portrait;
  return (
    <div className={cn(
      "comic-art relative isolate mx-auto w-full max-w-[38rem] min-w-0",
      previews.length ? "aspect-[1.85]" : "aspect-[2/1]",
    )}>
      {panorama && (
        <svg aria-hidden="true" className="absolute size-0">
          <defs>
            {/* Trois cases découpées dans un seul dessin pour garder la continuité du paysage. */}
            <clipPath id={clip} clipPathUnits="objectBoundingBox">
              <polygon points=".08,.10 .27,.10 .20,1 .01,1" />
              <polygon points=".29,.05 .77,.05 .70,.95 .22,.95" />
              <polygon points=".79,0 1,0 .93,.90 .72,.90" />
            </clipPath>
          </defs>
        </svg>
      )}
      <div className={cn(
        "absolute inset-y-0",
        panorama ? "inset-x-0 drop-shadow-[3px_4px_0_var(--brand-foreground)]" : "z-10 aspect-[3/4] h-full -rotate-4",
        !panorama && (previews.length ? "left-[6%]" : "inset-x-0 mx-auto"),
      )}>
        <img
          src={cover} alt={`Couverture de la série « ${title} »`} fetchPriority="high"
          onLoad={({ currentTarget: image }) => setPortrait(image.naturalWidth < image.naturalHeight * 4 / 3)}
          className={cn("size-full object-cover", !panorama && frame)}
          style={panorama ? { clipPath: `url(#${clip})` } : undefined}
        />
      </div>
      {previews.length > 0 && (
        <div className="absolute inset-y-[5%] right-[4%] left-[39%] flex -skew-x-[9deg] flex-col gap-1.5 sm:gap-2.5">
          {previews.map((chapter) => <ChapterPanel key={chapter._id} chapter={chapter} />)}
        </div>
      )}
    </div>
  );
}
