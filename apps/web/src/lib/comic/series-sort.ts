export const seriesSortLabels = {
  recentes: "Plus récentes",
  anciennes: "Plus anciennes",
  vues: "Plus vues",
  suivies: "Plus suivies",
  chapitres: "Plus de chapitres",
  titre: "Titre de A à Z",
};

export type SeriesSort = keyof typeof seriesSortLabels;

export function isSeriesSort(value: unknown): value is SeriesSort {
  return typeof value === "string" && Object.hasOwn(seriesSortLabels, value);
}

const byTitle = new Intl.Collator("fr", { numeric: true, sensitivity: "base" });

type Series = { title: string; viewCount: number; likeCount: number; chapterCount: number };

// L’ordre de publication du catalogue départage les ex æquo.
export function sortSeries<T extends Series>(items: T[], sort: SeriesSort) {
  switch (sort) {
    case "recentes": return items;
    case "anciennes": return [...items].reverse();
    case "vues": return [...items].sort((a, b) => b.viewCount - a.viewCount);
    case "suivies": return [...items].sort((a, b) => b.likeCount - a.likeCount);
    case "chapitres": return [...items].sort((a, b) => b.chapterCount - a.chapterCount);
    case "titre": return [...items].sort((a, b) => byTitle.compare(a.title, b.title));
  }
}
