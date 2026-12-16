export const maxSeriesNotes = 2400;
export const seriesStatuses = ["En cours", "En pause", "Terminée"] as const;
export const maxSeriesTags = 3;
export const seriesTags = [
  "Action", "Aventure", "Drame", "Enquête", "Fantastique", "Fantasy", "Historique", "Horreur",
  "Humour", "Jeunesse", "Romance", "Science-fiction", "Sport", "Super-héros", "Thriller", "Tranche de vie",
] as const;

export type SeriesTag = typeof seriesTags[number];

export function isSeriesTag(value: unknown): value is SeriesTag {
  return seriesTags.some((tag) => tag === value);
}

export const invalidSeriesTags = `Choisissez jusqu’à ${maxSeriesTags} tags différents dans la liste.`;

export function validSeriesTags(tags: unknown[]): tags is SeriesTag[] {
  return tags.length <= maxSeriesTags && tags.every(isSeriesTag) && new Set(tags).size === tags.length;
}

// Les premières séries importées ne contiennent qu’un genre.
export function tagsForSeries({ tags, genre }: { tags?: SeriesTag[]; genre?: string }) {
  return tags ?? (isSeriesTag(genre) ? [genre] : []);
}
