import { Link } from "@tanstack/react-router";
import { ArrowRight, Eye, Layers3, Trophy } from "lucide-react";
import { CompactCount } from "@/components/compact-count";
import { ProfileAvatar, Thumbnail } from "@/components/thumbnail";
import type { FeaturedCreator } from "@/lib/comic/creator-ranking";
import { formatComicViews } from "@/lib/comic/format";
import { cn } from "@/lib/utils";

export function CreatorFeatureDetails({ creator, actionClass }: { creator: FeaturedCreator; actionClass: string }) {
  const { _id, name, avatar, rank, tied, viewCount, period, bio, series } = creator;
  const compact = !!bio?.trim() && series.length > 0;
  return (
    <>
      <div className="grid w-full grid-cols-[auto_minmax(0,1fr)] items-center gap-x-3 gap-y-2 @min-[21rem]:gap-x-5">
        <ProfileAvatar
          name={name} src={avatar}
          className="size-12 bg-brand/15 text-xl text-primary ring-1 ring-foreground/10 @min-[21rem]:row-span-2 @min-[21rem]:size-18 @min-[21rem]:text-3xl @min-[27rem]:size-21"
        />
        <h2 title={name} className={cn(
          "comic-type text-[clamp(2rem,4.2vw,3.75rem)]",
          compact ? "truncate" : "line-clamp-2 wrap-anywhere",
        )}>{name}</h2>
        <div className="col-span-full flex flex-wrap items-center gap-x-4 gap-y-1 text-sm font-semibold tabular-nums @min-[21rem]:col-start-2">
          <span className="inline-flex items-center gap-1.5 text-primary">
            <Trophy aria-hidden="true" className="size-4" /> N° {rank}{tied && " ex æquo"}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Eye aria-hidden="true" className="size-4 text-primary" />
            <span><CompactCount count={viewCount} format={formatComicViews} /> {period === "week" ? "en 7 jours" : "au total"}</span>
          </span>
        </div>
      </div>
      {bio?.trim() && (
        <p className={cn(
          "mt-2 w-full max-w-lg shrink-0 text-sm wrap-anywhere text-muted-foreground @min-[26rem]:text-base",
          compact ? "line-clamp-2 @min-[26rem]:line-clamp-3" : "line-clamp-3",
        )}>
          {bio}
        </p>
      )}
      {series.length > 0 && <CreatorSeriesLinks series={series} compact={compact} />}
      <Link to="/createurs/$creatorId" params={{ creatorId: _id }} className={cn(actionClass, compact ? "mt-4" : "mt-6")}>
        Voir le profil <ArrowRight className="size-4" aria-hidden="true" />
      </Link>
    </>
  );
}

function CreatorSeriesLinks({ series, compact }: { series: FeaturedCreator["series"]; compact: boolean }) {
  return (
    <div className={cn("w-full", compact ? "mt-3" : "mt-5")}>
      <p className={cn(
        "mb-2.5 text-xs font-bold tracking-wider text-muted-foreground uppercase",
        compact && "@max-[22rem]:sr-only",
      )}>{series.length === 1 ? "Sa série" : "Ses séries"}</p>
      <div className="grid auto-cols-fr grid-flow-col gap-3 @min-[25rem]:gap-4">
        {series.map((work) => (
          <Link
            key={work._id} to="/series/$seriesId" params={{ seriesId: work._id }} title={work.title}
            className="group flex min-w-0 flex-col gap-1.5 rounded-md text-xs leading-tight font-semibold hover:text-primary only:flex-row only:items-center only:gap-2.5 @min-[22rem]:flex-row @min-[22rem]:items-center @min-[22rem]:gap-2.5 @min-[25rem]:text-sm"
          >
            <Thumbnail
              src={work.cover} fallback={<Layers3 className="size-4" />}
              className="h-12 w-full rounded-md bg-muted ring-1 ring-foreground/10 group-only:w-9 group-hover:ring-primary motion-safe:transition-transform motion-safe:group-hover:-translate-y-0.5 @min-[22rem]:w-9 @min-[27rem]:h-14 @min-[27rem]:w-10"
            />
            <span className="line-clamp-2 wrap-anywhere @min-[22rem]:line-clamp-3">{work.title}</span>
          </Link>
        ))}
      </div>
    </div>
  );
}
