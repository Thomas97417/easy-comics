import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { FunctionArgs } from "convex/server";

export type SeriesSort = NonNullable<FunctionArgs<typeof api.comicSeries.list>["sort"]>;

export const seriesSortLabels = {
  recentes: "Plus récentes",
  anciennes: "Plus anciennes",
  vues: "Plus vues",
  suivies: "Plus suivies",
  chapitres: "Plus de chapitres",
  titre: "Titre de A à Z",
} satisfies Record<SeriesSort, string>;

export function isSeriesSort(value: unknown): value is SeriesSort {
  return typeof value === "string" && Object.hasOwn(seriesSortLabels, value);
}
