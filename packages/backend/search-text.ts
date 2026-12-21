import { maxComicTitleLength } from "./comic-file";

export function normalizeSearchText(value: string) {
  return value.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "")
    .replace(/œ/g, "oe").replace(/æ/g, "ae")
    .replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

export function comicSearchFilter(text: string) {
  const normalized = normalizeSearchText(text.slice(0, maxComicTitleLength));
  // Convex accepte au plus 16 termes par recherche.
  const prefixes = normalized ? normalized.split(" ", 16) : [];
  return {
    search: prefixes.join(" "),
    matchesNormalized(searchText?: string) {
      const words = searchText?.split(" ") ?? [];
      return prefixes.length > 0 && prefixes.every(prefix => words.some(word => word.startsWith(prefix)));
    },
  };
}
