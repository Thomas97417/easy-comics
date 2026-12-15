export const fullNumber = new Intl.NumberFormat("fr-FR");
export const compactNumber = new Intl.NumberFormat("fr-FR", {
  notation: "compact",
  maximumFractionDigits: 1,
});

export function isCompactCount(count: number | undefined) {
  return count !== undefined && count >= 1_000;
}
