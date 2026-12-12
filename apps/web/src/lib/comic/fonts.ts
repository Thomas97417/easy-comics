export const comicFonts = {
  display: { name: "Titre condensé", weight: "italic 900", family: '"Barlow Condensed", sans-serif' },
  body: { name: "Sans-serif", weight: "700", family: '"Inter Variable", sans-serif' },
  caption: { name: "Monospace", weight: "700", family: "monospace" },
  "comic-neue": { name: "Comic Neue", weight: "700", family: '"Comic Neue", sans-serif' },
  "patrick-hand": { name: "Patrick Hand", weight: "400", family: '"Patrick Hand", cursive' },
  kalam: { name: "Kalam", weight: "700", family: "Kalam, cursive" },
  bangers: { name: "Bangers", weight: "400", family: "Bangers, sans-serif" },
  "lilita-one": { name: "Lilita One", weight: "400", family: '"Lilita One", sans-serif' },
  anton: { name: "Anton", weight: "400", family: "Anton, sans-serif" },
  "dm-serif-text": { name: "DM Serif Text", weight: "400", family: '"DM Serif Text", serif' },
  "space-mono": { name: "Space Mono", weight: "700", family: '"Space Mono", monospace' },
} as const;

export type ComicFont = keyof typeof comicFonts;

export function textFont(font: ComicFont, size: number) {
  const { weight, family } = Object.hasOwn(comicFonts, font) ? comicFonts[font] : comicFonts.body;
  return `${weight} ${size}px ${family}`;
}
