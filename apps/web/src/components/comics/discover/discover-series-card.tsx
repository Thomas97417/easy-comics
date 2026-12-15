import { Link } from "@tanstack/react-router";
import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { BookOpen, Eye, Heart } from "lucide-react";
import { comicChapters, comicNumber, formatComicViews } from "@/lib/comic/format";
import type { CollectionLayout } from "../layout-toggle";
import { PortraitCaption, PortraitCover } from "../publication-portrait";
import { DiscoverListRow } from "./discover-list-row";

export type DiscoverSeries = FunctionReturnType<typeof api.comicSeries.list>["page"][number];

export function DiscoverSeriesCard({ series, layout }: { series: DiscoverSeries; layout: CollectionLayout }) {
  if (layout === "list") return <DiscoverListRow item={series} />;
  const { _id, cover, title, viewCount, likeCount, chapterCount } = series;
  const views = viewCount === undefined ? "Vues indisponibles" : formatComicViews(viewCount);
  const likes = `${comicNumber.format(likeCount)} mention${likeCount > 1 ? "s" : ""} J’aime`;
  const chapters = comicChapters(chapterCount);

  return (
    <Link
      to="/series/$seriesId" params={{ seriesId: _id }}
      className="group block min-w-0 rounded-xl text-center focus-visible:outline-offset-4"
    >
      <PortraitCover cover={cover} series />
      <PortraitCaption title={title} list={false}>
        <span className="sr-only">{views}, {likes}, {chapters}</span>
        <span aria-hidden="true" title={views} className="inline-flex items-center gap-1">
          <Eye className="size-4" /> {viewCount === undefined ? "–" : comicNumber.format(viewCount)}
        </span>
        <span aria-hidden="true" title={likes} className="inline-flex items-center gap-1">
          <Heart className="size-3.5" /> {comicNumber.format(likeCount)}
        </span>
        <span aria-hidden="true" title={chapters} className="inline-flex items-center gap-1">
          <BookOpen className="size-3.5" />
          <span className="@min-[13rem]:hidden">{chapterCount}</span>
          <span className="hidden @min-[13rem]:inline">{chapters}</span>
        </span>
      </PortraitCaption>
    </Link>
  );
}
