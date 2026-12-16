import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { comicEpisodes, comicChapters, comicPages } from "../comic/format";
import type { PageMetadata } from "./head";

type Story = NonNullable<FunctionReturnType<typeof api.comicPublications.get>>;
type Series = NonNullable<FunctionReturnType<typeof api.comicSeries.get>>;
type Creator = NonNullable<FunctionReturnType<typeof api.comicPublications.creator>>;

export const creatorPath = (id: string) => `/createurs/${encodeURIComponent(id)}`;
export const seriesPath = (id: string) => `/series/${encodeURIComponent(id)}`;
export const chapterPath = (id: string) => `/publications/${encodeURIComponent(id)}`;

function person(origin: string, creator: Story["creator"]) {
  const url = new URL(creatorPath(creator._id), origin).href;
  return { "@type": "Person", "@id": `${url}#createur`, name: creator.name, url };
}

export function chapterMetadata(origin: string, story: Story) {
  const { _id, title, series, creator, genre, publishedAt, description, cover, pageCount } = story;
  const chapter = series ? `${story.webtoon ? "Épisode" : "Chapitre"} ${series.chapter ?? 1}` : "BD en ligne";
  const work = series && series.title !== title ? `${title} · ${series.title}` : title;
  const collection = series ? `, ${story.webtoon ? "épisode" : "chapitre"} ${series.chapter ?? 1} de la série « ${series.title} »` : "";
  return {
    path: chapterPath(_id),
    title: `${work} – ${chapter} — Trame`,
    description: description.trim() || `Lisez « ${title} » par ${creator.name}${collection}. Lecture en ligne sur Trame (${story.webtoon ? "webtoon" : comicPages(pageCount)}).`,
    image: cover,
    imageAlt: `Couverture de « ${title} »`,
    type: "article",
    schema: {
      "@type": "ComicStory", name: title, author: person(origin, creator), genre,
      datePublished: new Date(publishedAt).toISOString(),
      ...(series && {
        position: series.chapter ?? 1,
        isPartOf: { "@type": "ComicSeries", name: series.title, url: new URL(seriesPath(series._id), origin).href },
      }),
    },
  } satisfies PageMetadata;
}

export function seriesMetadata(origin: string, series: Series) {
  const { _id, title, creator, chapterCount, description, cover, genre } = series;
  const by = creator ? ` par ${creator.name}` : "";
  return {
    path: seriesPath(_id),
    title: `${title} – Série ${series.webtoon ? "webtoon" : "BD"}${by} — Trame`,
    description: description.trim() || `Découvrez « ${title} », une série ${series.webtoon ? "webtoon" : "BD"}${by}. Retrouvez ${(series.webtoon ? comicEpisodes : comicChapters)(chapterCount)} en lecture libre sur Trame.`,
    image: cover,
    imageAlt: `Couverture de la série « ${title} »`,
    schema: {
      "@type": "ComicSeries", name: title, genre,
      ...(creator && { author: person(origin, creator) }),
    },
  } satisfies PageMetadata;
}

export function creatorMetadata(origin: string, creator: Creator) {
  const { _id, name, bio, chapterCount, episodeCount = 0 } = creator;
  const count = [
    chapterCount > episodeCount && comicChapters(chapterCount - episodeCount),
    episodeCount > 0 && comicEpisodes(episodeCount),
  ].filter(Boolean).join(" et ");
  return {
    path: creatorPath(_id),
    title: `${name} – BD et séries — Trame`,
    description: bio?.trim() || `Découvrez les BD publiées par ${name} sur Trame et retrouvez ${count || comicChapters(0)} en lecture libre.`,
    type: "profile",
    schema: { "@type": "ProfilePage", mainEntity: person(origin, creator) },
  } satisfies PageMetadata;
}
