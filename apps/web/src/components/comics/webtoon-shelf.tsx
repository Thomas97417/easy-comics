import { convexQuery } from "@convex-dev/react-query";
import { useSuspenseQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight } from "lucide-react";
import { recentChapters } from "@/lib/comic/route-lists";
import { cn } from "@/lib/utils";

const latestWebtoons = convexQuery(recentChapters.query, recentChapters.page({ webtoon: true }));

export function WebtoonShelf({ className }: { className?: string }) {
  const { data } = useSuspenseQuery(latestWebtoons);
  const episodes = data.page.slice(0, 3);
  if (!episodes.length) return null;
  return (
    <section id="webtoons" aria-labelledby="latest-webtoons" className={cn("scroll-mt-24", className)}>
      <div className="mb-5 flex items-center justify-between gap-3">
        <h2 id="latest-webtoons" className="comic-type section-title text-[clamp(1.45rem,5.75vw,2.4rem)]">
          Webtoons à lire
        </h2>
        <Link to="/decouvrir" search={{ vue: "series", format: "webtoon" }} aria-label="Voir toutes les séries webtoon"
          className="flex items-center gap-2 text-sm font-semibold hover:text-primary">
          Tout voir <ArrowRight aria-hidden="true" className="size-5" />
        </Link>
      </div>
      <div className="grid gap-x-5 gap-y-7 sm:grid-cols-3">
        {episodes.map(({ _id, series, creator, title, description, cover, genre }) => (
          <article key={_id} className="min-w-0">
            <Link to="/publications/$publicationId" params={{ publicationId: _id }}
              aria-label={`Lire ${title}`} className="group relative block aspect-[1.54] overflow-hidden rounded-lg bg-muted focus-visible:outline-offset-4 sm:aspect-[1.12] lg:aspect-[1.45]">
              {cover && <img src={cover} alt="" decoding="async" loading="lazy"
                className="size-full object-cover object-[50%_35%] motion-safe:transition-transform motion-safe:duration-300 group-hover:scale-105" />}
              <div className="absolute inset-0 bg-linear-to-t from-black/90 via-black/10 to-transparent" />
              <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-4 lg:p-5">
                <div className="min-w-0 space-y-1.5 text-white">
                  <p className="font-mono text-[11px] font-bold tracking-widest uppercase">
                    {genre && genre + " · "}Chapitre {series?.chapter ?? 1}
                  </p>
                  <h3 className="comic-type truncate text-[clamp(1.45rem,2.35vw,2.2rem)]">{series?.title ?? title}</h3>
                </div>
                <span className="grid size-8 shrink-0 place-items-center rounded-full bg-white text-black group-hover:bg-brand">
                  <ArrowUpRight aria-hidden="true" className="size-5" />
                </span>
              </div>
            </Link>
            <div className="mt-2.5 flex justify-between gap-3 text-sm font-semibold">
              <Link to="/createurs/$creatorId" params={{ creatorId: creator._id }} className="truncate hover:text-primary">
                {creator.name}
              </Link>
              {series && <Link to="/series/$seriesId" params={{ seriesId: series._id }}
                className="shrink-0 text-primary hover:underline">Voir la série</Link>}
            </div>
            {description && <p className="mt-1 line-clamp-2 text-sm leading-5 text-pretty text-muted-foreground">{description}</p>}
          </article>
        ))}
      </div>
    </section>
  );
}
