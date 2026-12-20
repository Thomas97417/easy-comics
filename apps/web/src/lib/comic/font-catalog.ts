import { normalizeSearchText } from "@my-better-t-app/backend/search-text";
import { comicFonts, type ComicFont } from "./fonts";
import type { FontPreferences } from "./font-preferences";

const groups = [
  { label: "Essentiels", fonts: ["display", "body", "caption"] },
  { label: "Dialogues BD", fonts: ["comic-neue", "comic-relief", "balsamiq-sans", "coming-soon", "neucha", "sniglet", "architects-daughter", "itim"] },
  { label: "Manga et webtoon", fonts: ["nunito", "m-plus-rounded-1c", "zen-kaku-gothic-new", "oswald", "permanent-marker"] },
  { label: "Comics et action", fonts: ["bangers", "anton", "luckiest-guy", "racing-sans-one", "faster-one"] },
  { label: "Manuscrites", fonts: ["patrick-hand", "kalam", "caveat", "dancing-script", "indie-flower", "shadows-into-light", "pacifico"] },
  { label: "Horreur et suspense", fonts: ["creepster", "nosifer", "metal-mania", "rubik-wet-paint", "special-elite"] },
  { label: "Fantasy et légendes", fonts: ["cinzel", "medievalsharp", "uncial-antiqua", "pirata-one", "almendra"] },
  { label: "Science-fiction", fonts: ["space-mono", "orbitron", "chakra-petch", "vt323", "audiowide"] },
  { label: "Jeunesse", fonts: ["lilita-one", "fredoka", "chewy", "bubblegum-sans"] },
  { label: "Narration", fonts: ["dm-serif-text", "lora", "playfair-display"] },
] satisfies { label: string; fonts: ComicFont[] }[];

const index = new Map<ComicFont, string>();
for (const { label, fonts } of groups) {
  for (const id of fonts) {
    const { name, family } = comicFonts[id];
    index.set(id, normalizeSearchText([name, family.split(",")[0], label].join(" ")));
  }
}

export type FontView = "all" | "favorites" | "recent";

export function fontGroups(view: FontView, query: string, preferences: FontPreferences) {
  const source = view === "all" ? groups : [{ label: "", fonts: preferences[view] }];
  const search = normalizeSearchText(query);
  if (!search) return source;
  const terms = search.split(" ");
  return source.map(({ label, fonts }) => ({
    label,
    fonts: fonts.filter(id => terms.every(term => index.get(id)!.includes(term))),
  })).filter(group => group.fonts.length);
}
