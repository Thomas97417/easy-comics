import type { AgentContext } from "@my-better-t-app/backend/agent/commands";
import { fitPageSettings } from "@my-better-t-app/backend/page-settings";
import { bubbleLayout } from "../bubbles/layout";
import { bubbleTailSettings } from "../bubbles/tail-base";
import { layerLocations, panelFrame, selectedLayerEntries } from "../layer-stack";
import type { Comic, ComicPage } from "../model";

// A server still running the previous strict context schema rejects unknown page properties.
export function readProject(comic: Comic, page: ComicPage, selected: ReadonlySet<string>, includePageSettings = true): AgentContext {
  const selection = new Set(
    layerLocations(selectedLayerEntries(page.layers, selected)).map(({ entry }) => entry.id),
  );
  return {
    title: comic.title.slice(0, 200),
    active: page.id,
    ...(comic.webtoon && { webtoon: true as const }),
    ...(comic.webtoon && includePageSettings && {
      coverPageId: comic.pages.find(p => p.id === comic.coverPageId)?.id ?? comic.pages[0].id,
    }),
    selection: [...selection],
    pages: comic.pages.map(({ id, name, width, height, background, margin, gapAfter, coverOffset }) => fitPageSettings({
      id, name: name.slice(0, 200), width, height,
      ...(includePageSettings && { background, margin }),
      ...(comic.webtoon && { gapAfter: gapAfter ?? 0 }),
      ...(includePageSettings && comic.webtoon && { coverOffset }),
    })),
    layers: layerLocations(page.layers).map(({ entry, ancestors }) => {
      const base = {
        id: entry.id,
        kind: entry.kind,
        name: entry.name.slice(0, 200),
        parent: ancestors.at(-1)?.id,
        locked: entry.locked || ancestors.some((a) => a.locked),
      };
      if (entry.kind === "group") return { ...base, frameId: panelFrame(entry)?.id };
      const { x, y, width, height, rotation, hidden, flipX, flipY } = entry;
      return {
        ...base,
        bounds: { x, y, width, height },
        rotation,
        hidden,
        overflow: entry.overflow,
        fill: entry.fill, opacity: entry.opacity, border: entry.border, borderColor: entry.borderColor,
        ...("radius" in entry && { radius: entry.radius, polygon: entry.polygon }),
        ...(entry.kind === "image" && { fit: entry.fit, imagePlacement: entry.imagePlacement }),
        ...(entry.kind === "effect" && { effect: entry.effect }),
        ...(entry.kind === "text" && { sound: entry.sound }),
        ...(flipX && { flipX }),
        ...(flipY && { flipY }),
        ...("text" in entry && {
          text: entry.text.slice(0, 1200), fontSize: entry.fontSize, font: entry.font, align: entry.align,
          color: entry.color, textStroke: entry.textStroke, verticalAlign: entry.verticalAlign,
        }),
        ...(entry.kind === "bubble" && {
          bubbleTail: bubbleTailSettings(bubbleLayout(entry)),
        }),
      };
    }),
  };
}
