import type { AgentCommand } from "./commands";

// All aliases and existing layers that a command needs. New aliases are resolved
// by reviewPlan; only existing IDs become protected while a proposal is pending.
export function layerReferences(command: AgentCommand): string[] {
  if (command.tool === "groupLayers") return command.ids;
  if (!("id" in command)) return [];
  if (command.tool === "moveLayer") return [command.id, command.targetId];
  if ("panelId" in command && command.panelId) return [command.id, command.panelId];
  return [command.id];
}
