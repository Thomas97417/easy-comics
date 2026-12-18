import type { AgentCommand } from "@my-better-t-app/backend/agent/commands";
import { soundPresets } from "@my-better-t-app/backend/graphic-presets";
import { shapePoints } from "@my-better-t-app/backend/panel-shapes";
import { bubblePresets } from "../bubbles/presets";
import { bubbleStyleOf } from "../bubbles/style";
import { aimBubbleTail } from "../bubbles/tail-edit";
import { effects, effectOpacity, newEffect, newSound } from "../graphics/styles";
import { newText, type ComicPage, type FrameLayer, type Layer } from "../model";
import { isFrame } from "../panels/contents";

type Patch = Extract<AgentCommand, { tool: "updateLayer" }>["patch"];
type Addition = Extract<AgentCommand, { tool: "addText" | "addBubble" | "addEffect" | "addSound" }>;

export function applyAppearance(page: ComicPage, layer: Layer, changes: Patch): Layer {
  const { preset, bubbleTail, effect, sound, soundPreset, textStroke, shape, polygon, ...patch } = changes;
  const appearance = preset && bubblePresets.find((item) => item.id === preset)?.appearance;
  const updated = { ...layer, ...appearance, ...patch };
  if (layer.kind === "text" && layer.sound && patch.text && !patch.name && layer.name === layer.text.slice(0, 60)) {
    updated.name = patch.text.slice(0, 60);
  }
  if (isFrame(updated) && (polygon || shape)) updated.polygon = shapePoints(shape, polygon);
  if (updated.kind === "image" && patch.fit && !patch.imagePlacement) updated.imagePlacement = undefined;
  if (updated.kind === "effect" && effect) {
    const current = updated.effect;
    const next = effects.find((item) => item.style.pattern === effect.pattern);
    if (next && current.pattern !== next.style.pattern) {
      if (!patch.name) updated.name = next.name;
      if (patch.opacity === undefined && updated.opacity === effectOpacity(current.pattern))
        updated.opacity = effectOpacity(next.style.pattern);
      updated.effect = { ...next.style, color: current.color };
    }
    updated.effect = { ...updated.effect, ...effect };
  }
  if (updated.kind === "text" && (sound || soundPreset)) {
    if (soundPreset) {
      const style = soundPresets[soundPreset];
      updated.font = patch.font ?? style.font;
      updated.color = patch.color ?? style.color;
      updated.textStroke = { ...style.textStroke, width: Math.max(1, Math.round(updated.height * 0.03)) };
      updated.sound = style.sound;
    }
    updated.sound = { ...(updated.sound ?? soundPresets.boum.sound), ...sound };
  }
  if ((updated.kind === "text" || updated.kind === "bubble") && textStroke) {
    const old = updated.textStroke ?? { enabled: true, color: "#17131d", width: 4 };
    updated.textStroke = { ...old, ...textStroke };
    if (textStroke.width !== undefined && textStroke.enabled === undefined)
      updated.textStroke.enabled = textStroke.width > 0;
  }
  if (!bubbleTail || updated.kind !== "bubble") return updated;
  const { target, ...settings } = bubbleTail;
  const bubble = { ...updated, bubbleStyle: { ...bubbleStyleOf(updated), ...settings } };
  if (!target) return bubble;
  const point = { x: page.width * (target.x / 100), y: page.height * (target.y / 100) };
  return { ...bubble, bubbleStyle: aimBubbleTail(bubble, point, settings) };
}

export function createArtwork(page: ComicPage, command: Addition, frame?: FrameLayer): Layer {
  if (command.tool === "addSound") {
    const { id, pageId, panelId, tool, bounds, preset = "boum", ...options } = command;
    const layer = newSound(page, soundPresets[preset], frame);
    const height = bounds?.height ?? layer.height;
    const stroke = { ...layer.textStroke!, width: Math.max(1, Math.round(height * 0.03)) };
    return applyAppearance(
      page,
      { ...layer, name: command.text.slice(0, 60), textStroke: stroke, fontSize: Math.min(height, 640) },
      { ...bounds, ...options },
    );
  }
  const { id, pageId, panelId, tool, bounds, ...options } = command;
  if (command.tool === "addEffect") {
    const preset = effects.find((item) => item.style.pattern === command.effect.pattern)!;
    return applyAppearance(page, newEffect(page, preset, frame), { ...bounds, ...options });
  }
  return applyAppearance(page, newText(page, tool === "addBubble" ? "bubble" : "text"), { ...bounds, ...options });
}
