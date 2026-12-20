import { cropOutline, cutPolygons, shapePoints } from "../panel-shapes";
import type { AgentCommand, AgentContext, AgentPlan } from "./commands";
import { layoutBounds } from "./layout";
import { fitPageSettings } from "../page-settings";

export const construction: ReadonlySet<string> = new Set<AgentCommand["tool"]>([
  "createPage", "updatePage", "createLayout", "generateImage", "editImage", "cutPanel",
]);

// A long question, a dialogue correction and an image-only request do not need a second model call.
export function needsComposition(text = "") {
  return compositionRequest(text).staged;
}

export function compositionRequest(text = "") {
  const request = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const build = /\b(cree|creer|compose|realise|dessine|illustre|genere|concois|prepare|fabrique|fais|construis|decoupe|create|draw|design)\b/.test(request);
  const layout = /\b(planches?|cases?|pages?|manga|webtoon|bd|panorama|panels?|comic)\b/.test(request);
  const lettering = /\b(onomatopees?|bruitages?|dialogues?|bulles?|lettrage|repliques?|cartouches?|legendes?|sons?|bubbles?|lettering|sfx)\b|[«“]/.test(request);
  const effects = /\b(effets?|trames?|rayons?|hachures?|lignes de vitesse|croisillons?|effects?|screentones?)\b/.test(request);
  const multi = /\b(plusieurs|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|[2-9]|\d{2})\s+(cases?|planches?|pages?|panels?|illustrations?)\b/.test(request);
  return {
    staged: build && layout && ((lettering && effects) || (multi && (lettering || effects))),
    multiple: build && multi,
  };
}

type Box = { x: number; y: number; width: number; height: number };
type Frame = Box & { polygon?: { x: number; y: number }[] };

// Give the second pass real page coordinates, including each half of a diagonal panorama.
export function frameGuide(plan: AgentPlan, context: AgentContext) {
  const pages = new Map(context.pages.map(p => [p.id, p]));
  const frames = new Map<string, Frame>();
  for (const layer of context.layers) {
    if ((layer.kind === "panel" || layer.kind === "image") && layer.bounds && !layer.rotation && !layer.flipX && !layer.flipY)
      frames.set(layer.id, { ...layer.bounds, polygon: layer.polygon });
  }
  for (const c of plan.commands) {
    if (c.tool === "createPage") pages.set(c.pageId, { ...c, id: c.pageId });
    if (c.tool === "updatePage") pages.set(c.pageId, fitPageSettings({ ...pages.get(c.pageId)!, ...c.patch }));
    if (c.tool === "createLayout") {
      const preset = c.layout === "custom" ? undefined : layoutBounds(pages.get(c.pageId)!, c.layout);
      c.frames.forEach(({ id, bounds, shape, polygon }, i) => {
        frames.set(id, { ...(preset?.[i] ?? bounds!), polygon: shapePoints(shape, polygon) });
      });
    }
    if (c.tool === "generateImage" && c.bounds && !frames.has(c.id)) frames.set(c.id, c.bounds);
    if (c.tool !== "cutPanel") continue;
    const frame = frames.get(c.id);
    if (!frame) continue;
    cutPolygons(frame, c).forEach((points, i) => {
      const { left, top, width, height, polygon } = cropOutline(frame, points);
      frames.set(i ? c.secondId : c.id, {
        x: frame.x + left * frame.width, y: frame.y + top * frame.height, width, height, polygon,
      });
    });
  }
  return [...frames].map(([id, box]) => ({ id, ...box }));
}
