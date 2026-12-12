const comicDate = new Intl.DateTimeFormat("fr-FR", { dateStyle: "long", timeZone: "Europe/Paris" });

export function formatComicDate(timestamp: number) {
  return comicDate.format(timestamp);
}

export function comicPages(count: number) {
  return `${count} ${count === 1 ? "page" : "pages"}`;
}

export function comicChapters(count: number) {
  return `${count} ${count === 1 ? "chapitre" : "chapitres"}`;
}
