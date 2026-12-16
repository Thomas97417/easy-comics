import { Link } from "@tanstack/react-router";
import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { BookOpen, Eye, Layers3, PenTool, TrendingUp, Trophy, UsersRound } from "lucide-react";
import { CompactCount } from "@/components/compact-count";
import { formatComicDate } from "@/lib/comic/format";
import { cn } from "@/lib/utils";
import type { SeriesCardData } from "../comic-cards";
import { comicHeadline, comicWidth } from "../comic-layout";
import { FollowCreator } from "../community-actions";
import { BioEditor } from "./bio-editor";
import { CreatorArt } from "./creator-art";

type Creator = NonNullable<FunctionReturnType<typeof api.comicPublications.creator>>;

export function CreatorHeader({ creator, series }: { creator: Creator; series: SeriesCardData[] }) {
  const { _id, name, firstPublishedAt, viewer, genres, bio } = creator;
  return (
    <header className="print-panel overflow-hidden border-b">
      <div className={comicWidth}>
        <div className={cn(
          "grid items-center gap-8 pt-8 pb-9 sm:py-12 lg:gap-16",
          creator.seriesCount > 0 && "md:grid-cols-2",
        )}>
          <div className="min-w-0">
            <p className="flex items-center gap-2 font-mono text-xs font-bold tracking-widest text-primary uppercase">
              <PenTool aria-hidden="true" className="size-4" /> Profil créateur
            </p>
            <h1 className={cn(comicHeadline, "mt-3 text-[clamp(3.25rem,6.8vw,6rem)] wrap-anywhere")}>
              {name}<span aria-hidden="true" className="text-brand">.</span>
            </h1>
            {firstPublishedAt && (
              <p className="mt-2 text-sm text-muted-foreground">Publie depuis le {formatComicDate(firstPublishedAt)}</p>
            )}
            {bio && <p className="mt-4 max-w-xl text-sm leading-6 wrap-anywhere whitespace-pre-line sm:text-base">{bio}</p>}
            {genres.length > 0 && (
              <ul aria-label="Genres" className="mt-4 flex flex-wrap gap-1.5">
                {genres.map((genre) => (
                  <li key={genre} className="rounded-md border bg-card px-2.5 py-1 text-xs font-medium wrap-anywhere">{genre}</li>
                ))}
              </ul>
            )}
            <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
              {viewer?.own ? <BioEditor bio={bio} /> : <FollowCreator creatorId={_id} viewer={viewer} featured />}
              <Link to="/decouvrir" search={{ vue: "createurs" }} aria-label="Classement des créateurs" className="flex min-h-10 items-center gap-2 text-sm font-semibold hover:text-primary">
                <Trophy aria-hidden="true" className="size-4" />
                <span>Classement<span className="hidden lg:inline"> des créateurs</span></span>
              </Link>
            </div>
          </div>
          {creator.seriesCount > 0 && !series.length
            ? <div aria-hidden="true" className="aspect-[2.1]" />
            : <CreatorArt series={series} />}
        </div>
        <CreatorStats creator={creator} />
      </div>
    </header>
  );
}

function CreatorStats({ creator }: { creator: Creator }) {
  const { viewCount, weeklyViewCount, followerCount, seriesCount, chapterCount } = creator;
  const publicationType = !creator.episodeCount ? "Chapitre"
    : creator.episodeCount === chapterCount ? "Épisode" : "Publication";
  const stats = [
    { icon: Eye, label: "Vues au total", count: viewCount },
    { icon: TrendingUp, label: "Vues sur 7 jours", count: weeklyViewCount },
    { icon: UsersRound, label: followerCount > 1 ? "Abonnés" : "Abonné", count: followerCount },
    { icon: Layers3, label: seriesCount > 1 ? "Séries" : "Série", count: seriesCount },
    { icon: BookOpen, label: publicationType + (chapterCount > 1 ? "s" : ""), count: chapterCount },
  ];
  return (
    <dl className="grid grid-cols-6 gap-y-5 border-t py-5 sm:grid-cols-5 sm:py-6">
      {stats.map(({ icon: Icon, label, count }, index) => (
        <div key={label} className={cn(
          "flex min-w-0 flex-col-reverse items-center justify-end gap-1 px-1 text-center sm:col-span-1",
          index < 2 ? "col-span-3" : "col-span-2",
          index !== 0 && "border-l", index === 2 && "max-sm:border-l-0",
        )}>
          <dt className="text-xs text-muted-foreground sm:text-sm">{label}</dt>
          <dd className="comic-type flex max-w-full items-center gap-2 text-2xl wrap-anywhere tabular-nums sm:text-3xl">
            <Icon className="size-4 shrink-0 text-brand sm:size-5" aria-hidden="true" />
            <CompactCount count={count} />
          </dd>
        </div>
      ))}
    </dl>
  );
}
