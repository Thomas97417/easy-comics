import { readLocalValue, writeLocalValue } from "@/lib/local-storage";
import { uniqueColors } from "./colors";

export type Palette = { name: string; colors: string[] };
export type ColorPreferences = {
  recent: string[];
  favorites: string[];
  palettes: Palette[];
  selected?: string;
};

const temporary = new Map<string, ColorPreferences>();

function storageKey(ownerId?: string) {
  return `trame:studio:colors:v1:${ownerId ? "user:" + ownerId : "guest"}`;
}

function colors(value: unknown) {
  return Array.isArray(value) ? uniqueColors(value) : [];
}

export function readColorPreferences(ownerId?: string): ColorPreferences {
  const key = storageKey(ownerId);
  const fallback = temporary.get(key);
  if (fallback) return fallback;
  try {
    const saved = JSON.parse(readLocalValue(key) ?? "{}");
    const palettes: Palette[] = [];
    if (Array.isArray(saved.palettes)) {
      for (const entry of saved.palettes) {
        const name = typeof entry?.name === "string" && entry.name.trim();
        if (name && !palettes.some(palette => palette.name === name)) {
          palettes.push({ name, colors: colors(entry.colors) });
        }
      }
    }
    return {
      recent: colors(saved.recent).slice(0, 8),
      favorites: colors(saved.favorites),
      palettes,
      selected: typeof saved.selected === "string" ? saved.selected : undefined,
    };
  } catch {
    return { recent: [], favorites: [], palettes: [] };
  }
}

export function saveColorPreferences(preferences: ColorPreferences, ownerId?: string) {
  const key = storageKey(ownerId);
  if (writeLocalValue(key, JSON.stringify(preferences))) temporary.delete(key);
  else temporary.set(key, preferences);
}
