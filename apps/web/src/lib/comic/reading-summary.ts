import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { PaginatedQueryItem } from "convex/react";
import { clamp } from "./geometry";

export type Reading = PaginatedQueryItem<typeof api.comicReading.list>;

export function readingSummary(item: Reading, { includeProgress = true } = {}) {
  const { title, chapter, chapterCount, pageCount, webtoon, isNewChapter } = item;
  const page = Math.min(item.index + 1, pageCount);
  const chapterLabel = `Chapitre ${chapter}${chapterCount ? ` sur ${chapterCount}` : ""}`;
  const pageLabel = webtoon ? "Webtoon" : pageCount > 1 ? `Page ${page} sur ${pageCount}` : undefined;

  // Chaque chapitre occupe la même portion de la barre. Si des numéros
  // manquent, seule la progression dans le chapitre courant est connue.
  // Sur une dernière planche encore en cours, ne compter que la partie déjà parcourue.
  const finalPage = page === pageCount && (!chapterCount || chapter === chapterCount);
  const pagesRead = webtoon || finalPage ? page - 1 + clamp(item.pageOffset ?? 0, 0, 1) : page;
  const value = (chapterCount ? chapter - 1 : 0) + (item.completedThrough ? 0 : pagesRead / pageCount);
  const max = chapterCount ?? 1;
  const percent = Math.floor(100 * value / max);
  const progress = `${percent} % ${chapterCount ? "de la série" : "du chapitre"}`;
  const position = [chapterLabel, pageLabel, includeProgress && progress].filter(Boolean).join(", ");
  const action = isNewChapter ? "Lire la suite" : "Reprendre";
  const news = isNewChapter ? "Nouveau chapitre" : undefined;
  const label = news ? `${action} de ${title}, ${news}` : `${action} ${title}`;

  return {
    value, max, percent, progress, position, action, news, chapterLabel, pageLabel,
    page: !webtoon && pageCount > 1 && !isNewChapter ? page : undefined,
    ariaLabel: `${label}, ${position}`,
  };
}
