const comicDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" });
const shortComicDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "medium", timeZone: "Europe/Paris" });

export function formatComicDate(timestamp: number, short = false) {
  return (short ? shortComicDate : comicDate).format(timestamp);
}

export function comicPages(count: number) {
  return `${count} ${count === 1 ? "page" : "pages"}`;
}

export function comicChapters(count: number) {
  return `${count} ${count > 1 ? "chapitres" : "chapitre"}`;
}
