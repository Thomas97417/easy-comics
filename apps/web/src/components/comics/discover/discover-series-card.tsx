import { Link } from "@tanstack/react-router";
import { BookOpen, Eye, Heart } from "lucide-react";
import { comicEpisodes, comicChapters, formatComicLikes, formatComicViews } from "@/lib/comic/format";
import { compactNumber, isCompactCount } from "@/lib/format-count";
import type { SeriesCardData } from "../comic-cards";
import { ComicListRow } from "../comic-list-row";
import type { CollectionLayout } from "../layout-toggle";
import { PortraitCaption, PortraitCover } from "../publication-portrait";

export function DiscoverSeriesCard({ series, layout }: { series: SeriesCardData; layout: CollectionLayout }) {
  if (layout === "list") return <ComicListRow item={series} />;
  const { _id, cover, title, viewCount, likeCount, chapterCount } = series;
  const views = formatComicViews(viewCount);
  const likes = formatComicLikes(likeCount);
  const length = series.webtoon ? comicEpisodes : comicChapters;
  const chapters = length(chapterCount);
  const longStats = [viewCount, likeCount, chapterCount].some(isCompactCount);

  return (
    <Link
      to="/series/$seriesId" params={{ seriesId: _id }}
      className="group block min-w-0 rounded-xl text-center focus-visible:outline-offset-4"
    >
      <PortraitCover webtoon={series.webtoon} cover={cover} series />
      <PortraitCaption title={title} list={false}>
        <span className="sr-only">{views}, {likes}, {chapters}</span>
        <span aria-hidden="true" title={views} className="inline-flex items-center gap-1">
          <Eye className="size-4" /> {viewCount === undefined ? "–" : compactNumber.format(viewCount)}
        </span>
        <span aria-hidden="true" title={likes} className="inline-flex items-center gap-1">
          <Heart className="size-3.5" /> {compactNumber.format(likeCount)}
        </span>
        <span aria-hidden="true" title={chapters} className="inline-flex items-center gap-1">
          <BookOpen className="size-3.5" />
          <span className={longStats ? "@min-[17rem]:hidden" : "@min-[13rem]:hidden"}>{compactNumber.format(chapterCount)}</span>
          <span className={longStats ? "hidden @min-[17rem]:inline" : "hidden @min-[13rem]:inline"}>{length(chapterCount, compactNumber)}</span>
        </span>
      </PortraitCaption>
    </Link>
  );
}
