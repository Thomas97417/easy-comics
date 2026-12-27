import { simulatePlan } from "./validate";
import type { AgentCommand, AgentContext, AgentPlan } from "./commands";

export const construction: ReadonlySet<string> = new Set<AgentCommand["tool"]>([
  "createPage", "updatePage", "createLayout", "generateImage", "editImage", "cutPanel", "transformGroup", "ungroupLayers",
]);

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
