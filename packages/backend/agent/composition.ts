import { simulatePlan } from "./validate";
import type { AgentCommand, AgentContext, AgentPlan } from "./commands";

export const construction: ReadonlySet<string> = new Set<AgentCommand["tool"]>([
  "createPage", "updatePage", "createLayout", "generateImage", "editImage", "cutPanel", "transformGroup", "ungroupLayers",
]);

// A long question, a dialogue correction and an image-only request do not need a second model call.
export function needsComposition(text = "") {
  return compositionRequest(text).staged;
}

const exclusion = /\b(sans|aucun\w*|pas|ni|retire|supprime|uniquement|seulement|silence|muet\w*|without|only)\b/;

export function compositionRequest(text = "") {
  const request = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  const build = /\b((cree|compose|realise|dessine|illustre|genere|prepare|fabrique|decoupe)[rz]?|concois|faire|fais|fasses|faites|construis|create|draw|design)\b/.test(request) &&
    !/^(comment|pourquoi|quels?)\b/.test(request.trim());
  const layout = /\b(planches?|cases?|pages?|sequences?|manga|webtoon|bd|panorama|panels?|comic)\b/.test(request);
  // Keep explicit positive clauses ("sans dialogue, avec des bruitages").
  // Any restriction still suppresses unsolicited embellishment.
  const positive = request.split(/[,;.!?\n]|\b(?:mais|avec|ajoute|with|but)\b/)
    .filter(clause => !exclusion.test(clause)).join(" ");
  const sounds = /\b(onomatopees?|bruitages?|sfx|sound effects?|effets? sonores?|(?:un|des|les|deux) sons?)\b/g;
  const sound = !!positive.match(sounds);
  const lettering = /\b(dialogues?|bulles?|lettrage|repliques?|cartouches?|legendes?|bubbles?|lettering)\b|[«“]/.test(request);
  const effects = /\b(effets?|trames?|rayons?|hachures?|lignes de vitesse|croisillons?|effects?|screentones?)\b/.test(positive.replace(sounds, ""));
  const action = /\b(action|combat|poursuite|explosion|impact|course|choc|bataille)\b/.test(request);
  const multi = /\b(plusieurs|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|[2-9]|\d{2})\s+(cases?|planches?|pages?|panels?|illustrations?)\b/.test(request);
  return {
    staged: build && layout && (sound || effects || action || (multi && lettering)),
    multiple: build && multi,
    restricted: exclusion.test(request),
    creation: build && layout,
    sound, effects,
  };
}

// A valid image plan can still have missed a requested tool. Only suggest
// additions for a new scene, never infer an obligation from an edit or a silence.
export function graphicReview(text: string, plan: AgentPlan) {
  const request = compositionRequest(text);
  const images = plan.commands.filter(c => c.tool === "generateImage");
  if (!request.creation || !images.length) return;
  const missing: ("addSound" | "addEffect")[] = [];
  if (request.sound && !plan.commands.some(c => c.tool === "addSound")) missing.push("addSound");
  if (request.effects && !plan.commands.some(c => c.tool === "addEffect")) missing.push("addEffect");
  if (missing.length) return { missing };
  if (!request.restricted && images.length > 1 && !plan.commands.some(c => "text" in c || c.tool === "addEffect")) return { missing };
}

// Only insert new effects under lettering in the final overlay stack. Moving
// across a cut, transform or explicit layer operation would change its meaning.
export function withGraphics(base: AgentCommand[], additions: AgentCommand[]) {
  const commands = [...base];
  let start = base.length;
  while (start && ("text" in base[start - 1] || base[start - 1].tool === "addEffect")) start--;
  for (const extra of additions) {
    const index = extra.tool === "addEffect" ? commands.findIndex((c, i) =>
      i >= start && "text" in c && c.panelId === extra.panelId && c.pageId === extra.pageId) : -1;
    if (index < 0) commands.push(extra);
    else commands.splice(index, 0, extra);
  }
  return commands;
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
