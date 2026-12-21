import { normalizeAngle, type Geometry } from "../geometry";
import type { AgentCommand } from "./commands";

type Transform = Extract<AgentCommand, { tool: "transformGroup" }>;

// Scale and rotate around the same center, then translate in page pixels.
export function groupDestination(frame: Geometry, { dx = 0, dy = 0, rotation = 0, scale = 1 }: Transform) {
  const width = frame.width * scale, height = frame.height * scale;
  return {
    x: frame.x + (frame.width - width) / 2 + dx,
    y: frame.y + (frame.height - height) / 2 + dy,
    width, height, rotation: normalizeAngle(frame.rotation + rotation),
  };
}
