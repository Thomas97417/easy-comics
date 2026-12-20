import { readLocalValue, writeLocalValue } from "@/lib/local-storage";
import { comicFonts, type ComicFont } from "./fonts";

export type FontPreferences = {
  favorites: ComicFont[];
  recent: ComicFont[];
};

const maxRecent = 8;
const temporary = new Map<string, FontPreferences>();

function storageKey(ownerId?: string) {
  return `trame:studio:fonts:v1:${ownerId ? "user:" + ownerId : "guest"}`;
}

function knownFonts(value: unknown): ComicFont[] {
  if (!Array.isArray(value)) return [];
  return [...new Set(value.filter((id): id is ComicFont => typeof id === "string" && Object.hasOwn(comicFonts, id)))];
}

export function readFontPreferences(ownerId?: string): FontPreferences {
  const key = storageKey(ownerId);
  const fallback = temporary.get(key);
  if (fallback) return fallback;
  try {
    const saved = JSON.parse(readLocalValue(key) ?? "{}");
    return { favorites: knownFonts(saved.favorites), recent: knownFonts(saved.recent).slice(0, maxRecent) };
  } catch {
    return { favorites: [], recent: [] };
  }
}

function save(ownerId: string | undefined, preferences: FontPreferences) {
  const key = storageKey(ownerId);
  if (writeLocalValue(key, JSON.stringify(preferences))) temporary.delete(key);
  else temporary.set(key, preferences);
  return preferences;
}

export function toggleFavoriteFont(id: ComicFont, ownerId?: string) {
  const { favorites, recent } = readFontPreferences(ownerId);
  return save(ownerId, {
    favorites: favorites.includes(id) ? favorites.filter(font => font !== id) : [id, ...favorites],
    recent,
  });
}

export function rememberFont(id: ComicFont, ownerId?: string) {
  const { favorites, recent } = readFontPreferences(ownerId);
  return save(ownerId, { favorites, recent: [id, ...recent.filter(font => font !== id)].slice(0, maxRecent) });
}
