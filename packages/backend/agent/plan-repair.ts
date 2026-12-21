import { planSchema, type AgentContext, type AgentPlan } from "./commands";
import { newFrameIds } from "./cuts";

// Only remove a redundant self-reference to a frame already defined on this page.
// Never invent a destination, rename a layer, or turn a missing frame into a standalone drawing.
export function fillEmptyFrames(candidate: unknown, context: AgentContext) {
  const parsed = planSchema.safeParse(candidate);
  if (!parsed.success) return;
  const frames = new Map(context.layers.filter(l => l.kind === "panel").map(l => [l.id, context.active]));
  const indexes: number[] = [];
  for (const [index, command] of parsed.data.commands.entries()) {
    if (command.tool === "createLayout") {
      for (const frame of command.frames) frames.set(frame.id, command.pageId);
    } else if (command.tool === "cutPanel" && frames.get(command.id) === command.pageId) {
      for (const id of newFrameIds(command)) frames.set(id, command.pageId);
    } else if (command.tool === "generateImage" && frames.get(command.id) === command.pageId) {
      frames.delete(command.id);
      if (command.id === command.panelId) {
        delete command.panelId;
        indexes.push(index);
      }
    }
  }
  if (indexes.length) return { plan: parsed.data, indexes };
}

type DraftCommand = { tool?: unknown; id?: unknown; ids?: unknown; pageId?: unknown; targetId?: unknown };
export function draftCommands(candidate: unknown): DraftCommand[] {
  return candidate && typeof candidate === "object" && "commands" in candidate && Array.isArray(candidate.commands)
    ? candidate.commands.filter(c => c && typeof c === "object") : [];
}

// A repair may fix a reference in a new composition, never guess which existing
// layer was meant by a missing edit target.
export function isEdit(c: DraftCommand) {
  return c.tool === "updateLayer" || c.tool === "editImage" || c.tool === "moveLayer" || c.tool === "updatePage" ||
    c.tool === "cutPanel" || c.tool === "removeFromPanel" || c.tool === "placeInPanel" || c.tool === "groupLayers" ||
    c.tool === "transformGroup" || c.tool === "ungroupLayers";
}

export function preservesRequest(before: DraftCommand[], after: AgentPlan["commands"]) {
  if (before.length && !after.length) return false;
  const scope = (commands: DraftCommand[]) => commands.flatMap(c => {
    if (isEdit(c)) return [[c.tool, c.pageId, c.id, c.ids, c.targetId]];
    if (c.tool === "generateImage" || c.tool === "createPage") return [[c.tool, c.pageId]];
    return [];
  });
  return JSON.stringify(scope(before)) === JSON.stringify(scope(after));
}
