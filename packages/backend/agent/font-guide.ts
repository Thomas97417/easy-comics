import { comicFonts, type ComicFont } from "../comic-fonts";
import { font } from "./bubbles";
import { dialogue } from "./font-profiles/dialogue";
import { narration } from "./font-profiles/narration";
import { effects } from "./font-profiles/effects";
import { worlds } from "./font-profiles/worlds";

type FontProfile = {
  appearance: string;
  mood: string;
  emotions: string;
  voice: string;
  style: string;
  usage: string;
};

const profiles = {
  ...dialogue,
  ...narration,
  ...effects,
  ...worlds,
} satisfies Record<ComicFont, FontProfile>;

export const fonts = font.options.map(id => ({ id, name: comicFonts[id].name, ...profiles[id] }));
