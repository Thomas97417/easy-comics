import { simulatePlan } from "./validate";
import type { AgentCommand, AgentContext, AgentPlan } from "./commands";

export const construction: ReadonlySet<string> = new Set<AgentCommand["tool"]>([
  "createPage", "updatePage", "createLayout", "generateImage", "editImage", "cutPanel", "transformGroup", "ungroupLayers",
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

// The lettering pass uses the same frames, aliases and transforms as validation.
export function frameGuide(plan: AgentPlan, context: AgentContext) {
  const { targets } = simulatePlan(plan, context);
  return [...targets].flatMap(([id, layer]) => {
    if (id.startsWith(":") || (layer.kind !== "panel" && layer.kind !== "image") ||
      (layer.parent && targets.get(layer.parent)?.frameId && targets.get(layer.parent)?.frameId !== id)) return [];
    const { x, y, width, height, polygon, rotation, flipX, flipY } = layer;
    return [{ id, x, y, width, height, polygon, rotation, flipX, flipY, pageId: layer.pageId }];
  });
}
