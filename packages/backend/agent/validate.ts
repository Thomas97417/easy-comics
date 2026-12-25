import { maxComicPages } from "../comic-file";
import { fitPageSettings } from "../page-settings";
import { shapePoints } from "../panel-shapes";
import { checkBubble } from "./bubbles";
import { planSchema, isImageCommand, type AgentContext, type AgentPlan, type ImageCommand } from "./commands";
import { ensure, planLayers } from "./layer-validation";
import { effectBounds, layoutBounds, soundBounds } from "./layout";
import { validatePageCommand, type PageCommand } from "./pages";

export { lockedLayerIds } from "./layer-validation";
export type Drawing = {
  id: string; prompt: string; aspect: number; edit: boolean;
  continuity?: Extract<ImageCommand, { tool: "generateImage" }>["continuity"];
};

// Resolve the same identifiers, authorization and dimensions before billing and before rendering.
export function validatePlan(value: unknown, context: AgentContext) {
  const { plan, drawings } = simulatePlan(value, context);
  return { plan, drawings };
}

export function simulatePlan(value: unknown, context: AgentContext) {
  const plan = planSchema.parse(value);
  const pages = new Map(context.pages.map((page) => [page.id, page]));
  const { forPage, targets } = planLayers(context);
  const drawings: Drawing[] = [];
  const touched = new Set<string>();
  let cover: string | undefined;
  function setPage(command: PageCommand, page: AgentContext["pages"][number]) {
    if (validatePageCommand(command, page, context.webtoon)) {
      ensure(!cover || cover === page.id, "Choisissez une seule couverture par chapitre.");
      cover = page.id;
    }
    pages.set(page.id, fitPageSettings(page));
  }
  for (const c of plan.commands) {
    const { pageId } = c;
    touched.add(pageId);
    ensure(touched.size <= 4, "Limite de quatre planches par demande.");
    const page = pages.get(pageId);
    if (c.tool === "createPage") {
      ensure(!page && pages.size < maxComicPages);
      setPage(c, { ...c, id: pageId });
      continue;
    }
    ensure(page && (pageId === context.active || !context.pages.some(p => p.id === pageId)),
      "Seule la page active ou une nouvelle page peut être modifiée.", "page");
    if (c.tool === "updatePage") {
      setPage(c, { ...page, ...c.patch });
      continue;
    }
    const layers = forPage(pageId);
    if (c.tool === "createLayout") {
      const preset = c.layout === "custom" ? undefined : layoutBounds(page, c.layout);
      ensure(!preset || c.frames.length === preset.length);
      for (const [i, frame] of c.frames.entries()) {
        const box = preset?.[i] ?? frame.bounds;
        ensure(box && !(frame.shape && frame.polygon));
        const { x, y, width, height } = box;
        ensure(width > 0 && height > 0 && x >= 0 && y >= 0 && x + width <= page.width && y + height <= page.height);
        layers.insert(frame.id, "panel", box).polygon = shapePoints(frame.shape, frame.polygon);
      }
    } else if (isImageCommand(c)) {
      if (c.tool === "generateImage" && !layers.exists(c.id)) {
        const size = c.bounds ?? (c.panelId && layers.panel(c.panelId));
        ensure(size);
        layers.insert(c.id, "panel", size);
        if (c.panelId) layers.attach(c.id, c.panelId);
      } else if (c.tool === "generateImage") {
        ensure(!c.panelId, "Utilisez un nouvel identifiant pour une image dans la case.", "frame");
      }
      const t = layers.edit(c.id);
      ensure(t.kind === (c.tool === "editImage" ? "image" : "panel"));
      ensure(!t.copied, "Retouchez l’image source avant de la découper.");
      ensure(!drawings.some((d) => d.id === c.id));
      t.kind = "image";
      drawings.push({
        id: c.id, prompt: c.prompt, aspect: t.width / t.height, edit: c.tool === "editImage",
        ...(c.tool === "generateImage" && c.continuity && { continuity: c.continuity }),
      });
      ensure(drawings.length <= 16, "Limite de seize illustrations par demande.");
    } else if (c.tool === "groupLayers") {
      layers.group(c.id, c.ids, page);
    } else if (c.tool === "transformGroup" || c.tool === "ungroupLayers") {
      layers.modifyGroup(c);
    } else if (c.tool === "updateLayer") {
      layers.update(c.id, c.patch);
    } else if (c.tool === "cutPanel") {
      layers.cut(c);
    } else if (c.tool === "placeInPanel") {
      layers.attach(c.id, c.panelId, c.overflow);
    } else if (c.tool === "removeFromPanel" || c.tool === "moveLayer") {
      layers.move(c);
    } else {
      const kind = c.tool === "addBubble" ? "bubble" : c.tool === "addEffect" ? "effect" : "text";
      const parent = c.panelId ? layers.panel(c.panelId) : undefined;
      const box = c.bounds ?? (c.tool === "addSound" ? soundBounds(page, parent) : effectBounds(page, parent));
      const t = layers.insert(c.id, kind, box);
      if ("rotation" in c && c.rotation !== undefined) t.rotation = c.rotation;
      else if (c.tool === "addEffect" || c.tool === "addSound")
        t.rotation = (parent?.rotation ?? 0) - (c.tool === "addSound" ? 7 : 0);
      if (c.tool === "addBubble") t.bubbleShape = checkBubble(undefined, c);
      t.sound = c.tool === "addSound";
      if ("text" in c) t.text = c.text;
      const overflow = "overflow" in c && c.overflow;
      ensure(!overflow || c.panelId, "Le débordement nécessite une case.");
      if (c.panelId) layers.attach(c.id, c.panelId, overflow);
    }
  }
  return { plan, drawings, targets };
}

export function revisePlan(plan: AgentPlan, changes: { index: number; value: string }[]): AgentPlan {
  const commands = [...plan.commands];
  for (const { index, value } of changes) {
    const c = commands[index];
    ensure(c);
    if (isImageCommand(c)) {
      if (c.prompt !== value.trim()) {
        const { scene, ...picture } = c;
        if (picture.tool === "generateImage") delete picture.continuity;
        commands[index] = { ...picture, prompt: value };
      }
    }
    else if (c.tool === "addText" || c.tool === "addBubble" || c.tool === "addSound") commands[index] = { ...c, text: value };
    else if (c.tool === "updateLayer" && c.patch.text)
      commands[index] = { ...c, patch: { ...c.patch, text: value } };
    else if (c.tool === "createPage") commands[index] = { ...c, name: value };
    else ensure(false);
  }
  return { ...plan, commands };
}
