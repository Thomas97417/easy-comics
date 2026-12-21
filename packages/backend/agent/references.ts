import type { AgentCommand } from "./commands";
import { newFrameIds } from "./cuts";

// Unlike dependencies, these are the visible results of the command.
export function resultLayers(command: AgentCommand): string[] {
  if (command.tool === "createLayout") return command.frames.map(frame => frame.id);
  if (command.tool === "cutPanel") return [command.id, ...newFrameIds(command), ...(command.groupId ? [command.groupId] : [])];
  return "id" in command ? [command.id] : [];
}

// All aliases and existing layers that a command needs. New aliases are resolved
// by reviewPlan; only existing IDs become protected while a proposal is pending.
export function layerReferences(command: AgentCommand): string[] {
  if (command.tool === "groupLayers") return command.ids;
  if (!("id" in command)) return [];
  if (command.tool === "moveLayer") return [command.id, command.targetId];
  if ("panelId" in command && command.panelId) return [command.id, command.panelId];
  return [command.id];
}
