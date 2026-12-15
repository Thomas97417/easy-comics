const comicDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" });
const shortComicDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "Europe/Paris" });
export const comicTime = new Intl.DateTimeFormat("fr-FR", { timeStyle: "short", timeZone: "Europe/Paris" });
export const comicNumber = new Intl.NumberFormat("fr-FR");

export function formatComicDate(timestamp: number, short = false) {
  return (short ? shortComicDate : comicDate).format(timestamp);
}

export function comicPages(count: number) {
  return `${count} ${count === 1 ? "page" : "pages"}`;
}

export function comicChapters(count: number) {
  return `${count} ${count > 1 ? "chapitres" : "chapitre"}`;
}

export function formatComicViews(count: number | undefined) {
  if (count === undefined) return "Vues indisponibles";
  return `${comicNumber.format(count)} ${count > 1 ? "vues" : "vue"}`;
}

export function formatComicLikes(count: number) {
  return `${comicNumber.format(count)} mention${count > 1 ? "s" : ""} J’aime`;
}
