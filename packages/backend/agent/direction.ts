import { z } from "zod";
import { bubbleOptions, font, preset } from "./bubbles";
import { bounds, isImageCommand, type AgentContext, type AgentPlan } from "./commands";
import { color, effect, percent, point, sound, soundPreset, textStroke } from "./graphics";
import { simulatePlan, validatePlan } from "./validate";
import { newFrameIds, reviseDivider } from "./cuts";

// Keep identities, image requests, layer membership, order, approved copy and indices immutable.
// The model edits the artwork added by the proposal, never the existing project.
const change = z.strictObject({
  id: z.string().max(100),
  bounds: bounds.optional(),
  cut: z.strictObject({ from: point, to: point, index: z.number().int().min(1).max(15).optional() }).optional(),
  rotation: z.number().min(-360).max(360).optional(),
  opacity: percent.min(5).optional(),
  color: color.optional(),
  font: font.optional(),
  preset: preset.optional(),
  ...bubbleOptions,
  fontSize: z.number().min(6).max(640).optional(),
  textStroke: textStroke.partial().optional(),
  soundPreset: soundPreset.optional(),
  sound: sound.partial().optional(),
  effect: effect.omit({ pattern: true }).partial().optional(),
});

const message = z.string().trim().min(1).max(1200);
export const critique = z.strictObject({
  message, changes: z.array(change).max(48),
  continuityIssues: z.array(z.strictObject({
    id: z.string().max(100), correction: z.string().trim().min(1).max(320),
  })).max(16).optional(),
});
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
  if (/\b(egales?|egaux|symetriques?|equal|coin a coin|meme (largeur|hauteur|taille)|au (tiers|milieu|centre)|moities?|equidistantes?)\b/.test(prompt)) return false;
  if (/\b(a|apres|avant)\s+\d+\s*(px|pixels?)\b/.test(prompt)) return false;
  return !/(diagonale|coupe|separ(?:ation|e)|divise|decoup\w*|split|cut)[^.!?\n]{0,80}(\d\s*([%°]|degres?)|\d\s*[,;:/]\s*\d|milieu|centre)/.test(prompt);
}

export function canDirect(plan: AgentPlan) {
  return plan.commands.some(c => c.tool === "generateImage" || c.tool === "addBubble" || c.tool === "addSound" ||
    c.tool === "addText" || c.tool === "addEffect" || c.tool === "createLayout" && c.layout === "custom") ||
    plan.commands.filter(isImageCommand).length > 1;
}

export function refine(original: AgentPlan, context: AgentContext, response: unknown, request = "") {
  const { message, changes, continuityIssues } = critique.parse(response);
  const issues = original.commands.filter(isImageCommand).flatMap(({ id }, index) => {
    const issue = continuityIssues?.find(item => item.id === id);
    return issue ? [{ image: index + 1, correction: issue.correction }] : [];
  });
  let edits = 0;
  const commands = validatePlan(original, context).plan.commands;
  const baseline = JSON.stringify(commands);
  const existing = new Set(context.layers.map(layer => layer.id));
  const seen = new Set<string>();
  for (const { id, ...fields } of changes) {
    if (fields.cut) {
      const line = (fields.cut.index ?? 1) - 1;
      const key = id + ":" + line;
      if (seen.has(key) || !flexibleCut(request)) continue;
      const i = commands.findIndex(c => c.tool === "cutPanel" && newFrameIds(c)[0] === id);
      const cut = commands[i];
      if (cut?.tool !== "cutPanel" || existing.has(cut.id) ||
        !commands.some(c => c.tool === "generateImage" && c.id === cut.id)) continue;
      const frame = simulatePlan({ commands: commands.slice(0, i), message }, context).targets.get(cut.id);
      const revised = frame && reviseDivider(frame, cut, line, fields.cut);
      if (!revised) continue;
      commands[i] = revised;
      try { validatePlan({ commands, message }, context); }
      catch { commands[i] = cut; continue; }
      seen.add(key);
      edits++;
      continue;
    }
    if (seen.has(id)) continue;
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
    const graphic = command.tool === "addSound" || command.tool === "addEffect";
    const common = {
      ...command, ...(bounds && { bounds }), ...(graphic && rotation !== undefined && { rotation }),
      ...(graphic && opacity !== undefined && { opacity }),
    };
    const next = command.tool === "addEffect"
      ? { ...common, effect: { ...command.effect, ...effect, ...(color && { color }) } }
      : {
          ...common, ...(color && { color }), ...(fontSize && { fontSize }),
          ...(fields.font && { font: fields.font }),
          ...(command.tool === "addBubble" && refineBubble(command, fields)),
          ...("text" in command && textStroke && { textStroke: { ...command.textStroke, ...textStroke } }),
          ...(command.tool === "addSound" && fields.soundPreset && { preset: fields.soundPreset }),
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
  return { message, issues, plan: plan && JSON.stringify(plan.commands) !== baseline ? plan : undefined };
}
