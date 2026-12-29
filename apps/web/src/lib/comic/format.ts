import { fullNumber, isCompactCount } from "@/lib/format-count";

const comicDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" });
const shortComicDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "Europe/Paris" });
export const comicTime = new Intl.DateTimeFormat("fr-FR", { timeStyle: "short", timeZone: "Europe/Paris" });

export function formatComicDate(timestamp: number, short = false) {
  return (short ? shortComicDate : comicDate).format(timestamp);
}

export function comicPages(count: number, numbers = fullNumber) {
  return `${numbers.format(count)} ${count === 1 ? "page" : "pages"}`;
}

export function comicSequences(count: number, numbers = fullNumber) {
  return `Webtoon · ${sequenceCount(count, numbers)}`;
}

export function sequenceCount(count: number, numbers = fullNumber) {
  return `${numbers.format(count)} ${count > 1 ? "séquences" : "séquence"}`;
}

export function comicChapters(count: number, numbers = fullNumber) {
  return `${numbers.format(count)} ${count > 1 ? "chapitres" : "chapitre"}`;
}

// Certains projets importés portent déjà le nom de la série et le numéro, par exemple « Ligne Zéro · 02 · Huit secondes ».
export function shortChapterTitle(title: string, seriesTitle: string, chapter: number) {
  let name = title.trim();
  if (name.startsWith(seriesTitle)) {
    const rest = name.slice(seriesTitle.length).trimStart();
    if (!rest || rest.startsWith("·")) name = rest.slice(1).trimStart();
  }
  const prefix = /^(?:Ch\.\s*|Chapitre\s+)?(\d+)(?:\s*·\s*|$)/i.exec(name);
  return prefix && Number(prefix[1]) === chapter ? name.slice(prefix[0].length) : name;
}

// Le rattachement peut décaler un numéro de travail. Le titre du fichier reste intact.
export function shortDraftTitle(title: string, seriesTitle: string, chapter: number) {
  const generated = /^Chapitre (\d+)(?: · |$)/.exec(title);
  return shortChapterTitle(title, seriesTitle, generated ? Number(generated[1]) : chapter);
}

export function comicSeriesCount(count: number) {
  return `${fullNumber.format(count)} ${count > 1 ? "séries" : "série"}`;
}

export function formatComicViews(count: number | undefined, numbers = fullNumber) {
  if (count === undefined) return "Vues indisponibles";
  return `${numbers.format(count)} ${count > 1 ? "vues" : "vue"}`;
}

export function formatComicLikes(count: number) {
  return `${fullNumber.format(count)} mention${count > 1 ? "s" : ""} J’aime`;
}

export function formatComicComments(count: number) {
  return `${fullNumber.format(count)} commentaire${count > 1 ? "s" : ""}`;
}

// Sur les cartes entièrement cliquables, le lien recouvre les infobulles des compteurs.
export function comicStatsTitle({ viewCount, likeCount, commentCount, chapterCount }: {
  viewCount?: number;
  likeCount?: number;
  commentCount?: number;
  chapterCount?: number;
}) {
  if (![viewCount, likeCount, commentCount, chapterCount].some(isCompactCount)) return;
  return [
    viewCount !== undefined && formatComicViews(viewCount),
    likeCount !== undefined && formatComicLikes(likeCount),
    commentCount !== undefined && formatComicComments(commentCount),
    chapterCount !== undefined && comicChapters(chapterCount),
  ].filter(Boolean).join(" · ");
}
