import { z } from "zod";
import { bubbleOptions, font, preset } from "./bubbles";
import { bounds, type AgentContext, type AgentPlan } from "./commands";
import { color, effect, percent, point, sound, textStroke } from "./graphics";
import { validatePlan } from "./validate";

// Keep identities, image requests, layer membership, order, approved copy and indices immutable.
// The model edits the artwork added by the proposal, never the existing project.
const change = z.strictObject({
  id: z.string().max(100),
  bounds: bounds.optional(),
  cut: z.strictObject({ from: point, to: point }).optional(),
  rotation: z.number().min(-360).max(360).optional(),
  opacity: percent.min(5).optional(),
  color: color.optional(),
  font: font.optional(),
  preset: preset.optional(),
  ...bubbleOptions,
  fontSize: z.number().min(6).max(640).optional(),
  textStroke: textStroke.partial().optional(),
  sound: sound.partial().optional(),
  effect: effect.omit({ pattern: true }).partial().optional(),
});

const message = z.string().trim().min(1).max(1200);
export const critique = z.strictObject({ message, changes: z.array(change).max(48) });
export const comparison = z.strictObject({ message, preferAfter: z.boolean() });

function refineBubble(
  command: Extract<AgentPlan["commands"][number], { tool: "addBubble" }>,
  changes: Omit<z.infer<typeof change>, "id">,
) {
  const { preset, bubbleStyle, secondFontSize, bubbleTail } = changes;
  const style = { ...command.bubbleStyle, ...bubbleStyle };
  if (bubbleStyle?.resetManga) delete style.mangaPoints;
  if (bubbleStyle?.mangaPoints) delete style.resetManga;
  for (const key of ["firstBounds", "secondBounds"] as const) {
    if (bubbleStyle?.[key]) style[key] = { ...command.bubbleStyle?.[key], ...bubbleStyle[key] };
  }
  const tail = { ...command.bubbleTail, ...bubbleTail };
  if (bubbleTail?.anchor) {
    delete tail.tailSide;
    delete tail.tailPosition;
  } else if (bubbleTail?.tailSide || bubbleTail?.tailPosition !== undefined) delete tail.anchor;
  if (bubbleTail?.tailShape === "none" || bubbleTail?.tailTip !== undefined || bubbleTail?.tailReach !== undefined)
    delete tail.target;
  return {
    ...(preset && { preset }),
    ...(bubbleStyle && { bubbleStyle: style }),
    ...(secondFontSize !== undefined && { secondFontSize }),
    ...(bubbleTail && { bubbleTail: tail }),
  };
}

export function flexibleCut(text: string) {
  // Don't reinterpret an explicit cut position, angle or a request for equal parts.
  const prompt = text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
  if (/\b(egales?|egaux|symetriques?|equal|coin a coin)\b/.test(prompt)) return false;
  return !/(diagonale|coupe|separ(?:ation|e)|divise|decoup\w*|split|cut)[^.!?\n]{0,80}(\d\s*[%°]|\d\s*[,;:/]\s*\d|milieu|centre)/.test(prompt);
}

export function canDirect(plan: AgentPlan) {
  return plan.commands.some(c => c.tool === "addBubble" || c.tool === "addSound" ||
    c.tool === "addText" || c.tool === "addEffect" || c.tool === "createLayout" && c.layout === "custom" ||
    c.tool === "generateImage" && (!!c.bounds || plan.commands.some(step => step.tool === "cutPanel" && step.id === c.id)));
}

export function refine(original: AgentPlan, context: AgentContext, response: unknown, request = "") {
  const { message, changes } = critique.parse(response);
  let edits = 0;
  const commands = validatePlan(original, context).plan.commands;
  const baseline = JSON.stringify(commands);
  const existing = new Set(context.layers.map(layer => layer.id));
  const seen = new Set<string>();
  for (const { id, ...fields } of changes) {
    if (seen.has(id)) continue;
    if (fields.cut && flexibleCut(request)) {
      const cut = commands.find(c => c.tool === "cutPanel" && c.secondId === id);
      if (cut?.tool !== "cutPanel" || existing.has(cut.id) ||
        !commands.some(c => c.tool === "generateImage" && c.id === cut.id)) continue;
      const { from, to } = fields.cut;
      // Do not change the reading direction, gutter, or the two edges that are split.
      if (!["x", "y"].every(key => {
        const k = key as "x" | "y";
        const span = cut.from[k] - cut.to[k];
        return Math.abs(span) === 1 ? cut.from[k] === from[k] && cut.to[k] === to[k] :
          Math.sign(span) === Math.sign(from[k] - to[k]);
      })) continue;
      const previous = { from: cut.from, to: cut.to };
      Object.assign(cut, { from, to });
      try { validatePlan({ commands, message }, context); }
      catch { Object.assign(cut, previous); continue; }
      seen.add(id);
      edits++;
      continue;
    }
    const index = commands.findIndex(c => "id" in c && c.id === id && c.tool.startsWith("add"));
    const command = commands[index];
    if (!command) {
      if (!fields.bounds) continue;
      for (const c of commands) {
        if (c.tool === "generateImage" && c.id === id && c.bounds && !existing.has(id)) {
          const previous = c.bounds;
          c.bounds = fields.bounds;
          try { validatePlan({ commands, message }, context); }
          catch { c.bounds = previous; continue; }
          seen.add(id);
          edits++;
          break;
        }
        if (c.tool !== "createLayout" || c.layout !== "custom") continue;
        const frame = c.frames.find(f => f.id === id);
        if (!frame) continue;
        const previous = frame.bounds;
        frame.bounds = fields.bounds;
        try { validatePlan({ commands, message }, context); }
        catch { frame.bounds = previous; continue; }
        seen.add(id);
        edits++;
      }
      continue;
    }
    const { bounds, rotation, opacity, color, effect, fontSize, sound, textStroke } = fields;
    const common = {
      ...command, ...(bounds && { bounds }), ...(rotation !== undefined && { rotation }),
      ...(opacity !== undefined && { opacity }),
    };
    const next = command.tool === "addEffect"
      ? { ...common, effect: { ...command.effect, ...effect, ...(color && { color }) } }
      : {
          ...common, ...(color && { color }), ...(fontSize && { fontSize }),
          ...(fields.font && { font: fields.font }),
          ...(command.tool === "addBubble" && refineBubble(command, fields)),
          ...("text" in command && textStroke && { textStroke: { ...command.textStroke, ...textStroke } }),
          ...(command.tool === "addSound" && sound && { sound: { ...command.sound, ...sound } }),
        };
    const parsed = validatePlan({ commands: commands.map((c, i) => i === index ? next : c), message }, context);
    const checked = parsed.plan.commands[index];
    if (JSON.stringify(checked) !== JSON.stringify(command)) {
      commands[index] = checked;
      seen.add(id);
      edits++;
    }
  }
  const plan = edits ? validatePlan({ message: original.message, commands }, context).plan : undefined;
  return { message, plan: plan && JSON.stringify(plan.commands) !== baseline ? plan : undefined };
}
