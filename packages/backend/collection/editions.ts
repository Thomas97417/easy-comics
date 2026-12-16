import { v, type Infer } from "convex/values";
import { maxComicPages, sequenceSlices, webtoonWidth } from "../comic-file";
import { filenames, pageSize, publications, series } from "./manifest";
import { webtoonSamples } from "./webtoons";

export const sequenceMetadata = v.record(v.string(), v.array(v.object({
  height: v.number(), gapAfter: v.number(), alt: v.string(),
})));
export type SequenceMetadata = Infer<typeof sequenceMetadata>;

const albums = {
  series,
  filenames,
  publications: publications.map((story) => ({
    ...story, description: "", webtoon: undefined, slices: undefined, pageCount: 1,
    cover: story.slug + "-apercu.webp", pages: [story.slug + ".webp"],
    pageInfo: [{ ...pageSize, alt: story.transcript }],
  })),
};

// Les hauteurs viennent du projet de l’atelier. Comme à la publication,
// recalculer la découpe côté serveur, en conservant les pauses entre cases.
export function edition(sequences?: SequenceMetadata) {
  if (!sequences) return albums;
  // Les anciens exports contiennent seulement les premiers chapitres.
  const selected = webtoonSamples.filter((story) => !("seriesSlug" in story) || sequences[story.slug]);
  const chapters = selected.reverse().map((story) => {
    const { slug, title, blurb, tags } = story;
    const parts = sequences[slug];
    if (!parts?.length || parts.length > maxComicPages) throw new Error("Chapitre incomplet.");
    const pageInfo = parts.flatMap((part) =>
      sequenceSlices({ ...part, width: webtoonWidth }).map((height, i) => ({
        width: webtoonWidth, height, alt: i === 0 ? part.alt : "",
      })),
    );
    return {
      slug, title, genre: tags[0], tags: [...tags], description: blurb,
      webtoon: true as const,
      seriesSlug: "seriesSlug" in story ? story.seriesSlug : undefined,
      chapter: "chapter" in story ? story.chapter : 1,
      pageCount: parts.length, pageInfo, slices: pageInfo.map(({ height }) => height),
      cover: slug + "-apercu.jpg", pages: pageInfo.map((_, i) => slug + "-" + i + ".jpg"),
    };
  }).sort((a, b) => a.chapter - b.chapter);
  return {
    series: [],
    publications: chapters,
    filenames: chapters.flatMap(chapterFiles),
  };
}

export type Edition = ReturnType<typeof edition>;

export function chapterFiles({ slug, cover, pages }: { slug: string; cover: string; pages: string[] }) {
  return [slug + ".comic", cover, ...pages];
}
