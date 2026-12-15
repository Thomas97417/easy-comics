export function layoutBounds(page: { width: number; height: number }, layout: "strips" | "grid" | "split") {
  const columns = layout === "strips" ? 1 : 2;
  const rows = layout === "strips" ? 3 : layout === "grid" ? 2 : 1;
  const margin = Math.round(Math.min(page.width, page.height) * 0.045);
  const gutter = Math.round(margin * 0.45);
  const width = Math.floor((page.width - 2 * margin - (columns - 1) * gutter) / columns);
  const height = Math.floor((page.height - 2 * margin - (rows - 1) * gutter) / rows);
  return Array.from({ length: columns * rows }, (_, index) => ({
    x: margin + (index % columns) * (width + gutter),
    y: margin + Math.floor(index / columns) * (height + gutter),
    width,
    height,
  }));
}
