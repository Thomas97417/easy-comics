import { ConvexError, v, type Infer } from "convex/values";
import { isImageCommand, type AgentContext, type AgentPlan } from "./commands";

export const maxRequestLength = 6000;
export const maxAnnotationLength = 1200;
export const maxAnnotatedPlans = 4;
export const maxAnnotationImages = 4;
export const annotation = v.object({
  sourceTurnId: v.optional(v.id("agentTurns")),
  pageId: v.string(),
  sectionId: v.optional(v.string()),
  commandIndex: v.optional(v.number()),
  studio: v.optional(v.object({
    layerId: v.optional(v.string()),
    point: v.optional(v.object({ x: v.number(), y: v.number() })),
    ui: v.optional(v.literal(true)),
  })),
  label: v.string(),
  text: v.string(),
});
export type Annotation = Infer<typeof annotation>;
export type AnnotationTarget = Omit<Annotation, "text">;

export function annotationSources(notes: Annotation[] = []) {
  return new Set(notes.flatMap((note) => note.sourceTurnId ? [note.sourceTurnId] : []));
}

export function annotationKey({ sourceTurnId, pageId, sectionId, commandIndex, studio, label }: AnnotationTarget) {
  if (studio) return JSON.stringify(["studio", pageId, studio.layerId, studio.point?.x, studio.point?.y, studio.ui && label]);
  return JSON.stringify([sourceTurnId, pageId, sectionId, commandIndex]);
}

export function requestLength(text: string, annotations: Annotation[] = []) {
  return annotations.reduce((length, note) => length + note.text.length + note.label.length, text.trim().length);
}

// Only the author's words can request a page reference, never an automatically generated label.
export function requestWithAnnotations(text: string, annotations: Annotation[] = []) {
  return [text, ...annotations.map((note) => note.text)].join("\n");
}

function hasTarget({ commands }: AgentPlan, { pageId, sectionId, commandIndex }: Annotation) {
  if (commandIndex !== undefined) {
    return sectionId === undefined && Number.isInteger(commandIndex) && commands[commandIndex]?.pageId === pageId;
  }
  return commands.some((command) => {
    if (command.pageId !== pageId) return false;
    if (sectionId === undefined) return true;
    if (command.tool === "createLayout") return command.frames.some((frame) => frame.id === sectionId);
    return (isImageCommand(command) || command.tool === "groupLayers") && command.id === sectionId;
  });
}

function validateNotes(notes: Annotation[], valid: (note: Annotation) => boolean, error: string) {
  const keys = new Set<string>();
  for (const note of notes) {
    const key = annotationKey(note);
    if (!valid(note) || keys.has(key)) throw new ConvexError(error);
    if (!note.label.trim() || note.label.length > 360 || !note.text.trim() || note.text.length > maxAnnotationLength) {
      throw new ConvexError("Vérifiez la longueur de l’annotation.");
    }
    keys.add(key);
  }
}

export function validateAnnotations(plan: AgentPlan, notes: Annotation[]) {
  validateNotes(notes, (note) => !note.studio && hasTarget(plan, note),
    "Cette annotation ne correspond pas au découpage ou existe déjà.");
}

// Illustration files follow the global order of image commands, even across pages.
export function matchesIllustration(plan: AgentPlan, note: Annotation, output: number) {
  if (output < 0) return false;
  let number = 0;
  return plan.commands.some((command, index) => {
    if (!isImageCommand(command) || number++ !== output || command.pageId !== note.pageId) return false;
    return note.commandIndex !== undefined ? note.commandIndex === index : !!note.sectionId;
  });
}

export function validateStudioAnnotations(context: AgentContext, notes: Annotation[]) {
  validateNotes(notes, ({ studio, sourceTurnId, sectionId, commandIndex, pageId }) => {
    if (!studio || sourceTurnId || sectionId !== undefined || commandIndex !== undefined) return false;
    const page = context.pages.find((item) => item.id === pageId);
    if (!page) return false;
    const { point, layerId, ui } = studio;
    if (layerId !== undefined && (pageId !== context.active || !context.layers.some((item) => item.id === layerId))) return false;
    return !point || (!ui && Number.isInteger(point.x) && point.x >= 0 && point.x <= page.width &&
      Number.isInteger(point.y) && point.y >= 0 && point.y <= page.height);
  }, "Cette annotation ne correspond plus à l’atelier ou existe déjà.");
}

// Older clients explicitly listed the source layers in selection. New ones use annotations only.
export function isImageSource(context: AgentContext, notes: Annotation[], id: string) {
  const layers = new Map(context.layers.map((item) => [item.id, item]));
  const image = layers.get(id);
  if (image?.kind !== "image") return false;
  if (context.selection.includes(id)) return true;
  const targets = new Set(notes.flatMap(({ studio }) => studio?.layerId && !studio.ui ? [studio.layerId] : []));
  if (targets.has(id)) return true;
  const visited = new Set<string>();
  let parent = image.parent;
  while (parent && !visited.has(parent)) {
    visited.add(parent);
    const group = layers.get(parent);
    if (group?.kind !== "group") return false;
    if (targets.has(parent) || (group.frameId && targets.has(group.frameId) && layers.get(group.frameId)?.kind === "panel")) return true;
    parent = group.parent;
  }
  return false;
}
