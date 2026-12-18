export const pageFormats = [
  { name: "Portrait", width: 1000, height: 1400 },
  { name: "Carré", width: 1200, height: 1200 },
  { name: "Paysage", width: 1400, height: 1000 },
];

export const sequenceRhythms = [
  ["Aucun", 0], ["Serré", 60], ["Normal", 160], ["Pause", 360], ["Silence", 720], ["Révélation", 1200],
] as const;

type Size = { width: number; height: number };
type Settings = Size & { margin?: number; coverOffset?: number };

export function maximumPageMargin({ width, height }: Size) {
  return Math.max(0, Math.floor((Math.min(width, height) - 1) / 2));
}

export function pageMargin(page: Size & { margin?: number }) {
  const { margin = 0 } = page;
  return Number.isFinite(margin) ? Math.min(Math.max(0, Math.round(margin)), maximumPageMargin(page)) : 0;
}

export function coverHeight(width: number) {
  return Math.round(width * 1.4);
}

export function maximumCoverOffset({ width, height }: Size) {
  return Math.max(0, height - coverHeight(width));
}

// Keep existing guides and cover crops in range when resizing, without scaling the artwork.
export function fitPageSettings<T extends Settings>(page: T): T {
  return {
    ...page,
    ...(page.margin !== undefined && { margin: pageMargin(page) }),
    ...(page.coverOffset !== undefined && { coverOffset: Math.min(page.coverOffset, maximumCoverOffset(page)) }),
  };
}
