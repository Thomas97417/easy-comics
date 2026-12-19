import type { AnnotationTarget } from "@my-better-t-app/backend/agent/annotations";
import { isImageCommand, toolLabels, type AgentCommand } from "@my-better-t-app/backend/agent/commands";
import { frameKey } from "@my-better-t-app/backend/agent/review";
import { sequenceRhythms } from "@my-better-t-app/backend/page-settings";
import { bubblePresets } from "../bubbles/presets";
import { comicFonts } from "../fonts";
import type { StoryboardPage, StoryboardSection, StoryboardStep } from "./storyboard";

export function sectionKeys(section: StoryboardSection, keys: string[]) {
  const result = section.steps.map(({ index }) => String(index));
  if (section.groupIndex !== undefined) result.push(String(section.groupIndex));
  if (section.frameId && keys.includes(frameKey(section.frameId))) result.push(frameKey(section.frameId));
  return result;
}

export function sectionName(section: StoryboardSection) {
  if (section.number) return "Case " + section.number;
  if (section.steps.length && section.steps.every(step => step.command.tool === "updatePage")) return "Réglages";
  return section.group?.name ?? "Éléments de la planche";
}

export function describePageSettings(settings: Extract<AgentCommand, { tool: "updatePage" }>["patch"]) {
  const { name, width, height, background, margin, gapAfter, cover, coverOffset } = settings;
  const rhythm = sequenceRhythms.find(([, gap]) => gap === gapAfter)?.[0];
  return [
    name && "Nom « " + name + " »",
    width && height ? width + " × " + height + " px" : width ? "Largeur " + width + " px" : height && "Hauteur " + height + " px",
    background && "Papier " + background.toUpperCase(),
    margin !== undefined && "Marge " + margin + " px",
    gapAfter !== undefined && "Espace après la séquence " + gapAfter + " px" + (rhythm ? " (" + rhythm + ")" : ""),
    (cover || coverOffset !== undefined) && "Couverture du chapitre",
    coverOffset !== undefined && "Décalage vertical " + coverOffset + " px",
  ].filter(Boolean).join(" · ");
}

export function describeLettering(patch: Extract<AgentCommand, { tool: "updateLayer" }>["patch"]) {
  const { font, fontSize, secondFontSize, bubbleStyle: style, bubbleTail } = patch;
  return [
    font && comicFonts[font].name,
    fontSize && fontSize + " px",
    secondFontSize === "shared" ? "Taille commune" : secondFontSize && "2ᵉ réplique à " + secondFontSize + " px",
    patch.align && "Alignement horizontal",
    style?.shape && "Forme de la bulle",
    style?.mangaPoints && "Tracé manga de " + style.mangaPoints.length + " points",
    style?.resetManga && "Tracé manga d’origine",
    style?.outline && ({ solid: "Trait continu", dotted: "Pointillé", dashed: "Tirets", pencil: "Crayon" })[style.outline],
    style?.relief !== undefined && "Relief du tracé " + style.relief + " %",
    style?.cornerRadius !== undefined && "Rayon des coins " + style.cornerRadius + " px",
    style?.firstBounds && "Géométrie de la première bulle",
    style?.secondBounds && "Géométrie de la seconde bulle",
    style?.readingOrder && "Sens de lecture",
    bubbleTail && (bubbleTail.anchor ? "Attache de la queue déplacée" : "Queue de bulle"),
  ].filter(Boolean).join(" · ");
}

export function sectionId(section: StoryboardSection) {
  return section.existingFrame ? section.group?.id : section.frameId ?? section.group?.id;
}

export function focusedSection(page: StoryboardPage, focus?: AnnotationTarget) {
  if (!focus || page.id !== focus.pageId) return 0;
  return Math.max(0, page.sections.findIndex((section) => focus.commandIndex !== undefined
    ? section.steps.some(({ index }) => index === focus.commandIndex)
    : !!focus.sectionId && sectionId(section) === focus.sectionId));
}

function editable(command: AgentCommand) {
  if (isImageCommand(command)) return command.prompt;
  if (command.tool === "updateLayer") return command.patch.text;
  if ("text" in command) return command.text;
}

export function storyboardItems(steps: StoryboardStep[]) {
  const labels = steps.map(({ command }) => {
    const preset = command.tool === "addBubble" && bubblePresets.find((p) => p.id === command.preset);
    return preset ? preset.name : toolLabels[command.tool];
  });
  const occurrences = new Map<string, number>();
  return steps.map((step, index) => {
    const label = labels[index];
    const number = (occurrences.get(label) ?? 0) + 1;
    occurrences.set(label, number);
    const repeated = number > 1 || labels.includes(label, index + 1);
    return { ...step, value: editable(step.command), label: repeated ? label + " " + number : label };
  });
}

// Keep each target tied to the original plan, even when some steps are hidden.
export function annotationTargets(page: StoryboardPage, name: string, section?: StoryboardSection, sourceTurnId?: AnnotationTarget["sourceTurnId"]) {
  const pageId = page.id;
  const targets: AnnotationTarget[] = [{ pageId, sourceTurnId, label: name }];
  if (section) {
    const id = sectionId(section);
    const prefix = [name, sectionName(section)].join(" · ");
    if (id) targets.unshift({ pageId, sourceTurnId, sectionId: id, label: prefix });
    for (const { index, label } of storyboardItems(section.steps)) {
      targets.push({ pageId, sourceTurnId, commandIndex: index, label: prefix + " · " + label });
    }
  }
  return targets;
}
