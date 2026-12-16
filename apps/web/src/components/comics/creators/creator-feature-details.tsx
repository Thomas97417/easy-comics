import { Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, Eye, Trophy } from "lucide-react";
import { CompactCount } from "@/components/compact-count";
import type { FeaturedCreator } from "@/lib/comic/creator-ranking";
import { formatComicViews } from "@/lib/comic/format";
import { cn } from "@/lib/utils";

export function CreatorFeatureDetails({ creator, actionClass }: { creator: FeaturedCreator; actionClass: string }) {
  const { _id, name, rank, tied, viewCount, period, bio, series } = creator;
  return (
    <>
      <h2 className="comic-type line-clamp-2 text-[clamp(2rem,4.2vw,3.75rem)] wrap-anywhere">{name}</h2>
      <div className="mt-3 flex max-w-full flex-wrap items-center gap-x-5 gap-y-1.5 text-sm font-semibold tabular-nums">
        <span className="inline-flex items-center gap-1.5 text-primary">
          <Trophy aria-hidden="true" className="size-4" /> N° {rank}{tied && " ex æquo"}
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Eye aria-hidden="true" className="size-4 text-primary" />
          <span><CompactCount count={viewCount} format={formatComicViews} /> {period === "week" ? "en 7 jours" : "au total"}</span>
        </span>
      </div>
      {bio?.trim() ? (
        <p className="mt-4 line-clamp-3 h-[3lh] w-full max-w-lg shrink-0 text-sm leading-6 wrap-anywhere text-muted-foreground sm:text-base">
          {bio}
        </p>
      ) : series.length > 0 && (
        <div className="mt-4 flex w-full flex-col items-start text-sm leading-6 text-muted-foreground sm:text-base">
          {series.map((work) => (
            <Link
              key={work._id} to="/series/$seriesId" params={{ seriesId: work._id }}
              className="inline-flex max-w-full items-center gap-1.5 hover:text-primary hover:underline"
            >
              <span className="truncate">{work.title}</span><ArrowUpRight aria-hidden="true" className="size-3.5 shrink-0" />
            </Link>
          ))}
        </div>
      )}
      <Link to="/createurs/$creatorId" params={{ creatorId: _id }} className={cn(actionClass, "mt-5")}>
        Voir le profil <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </>
  );
}
