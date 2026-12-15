import { ConvexError, v, type Infer } from "convex/values";
import { isImageCommand, type AgentPlan } from "./commands";

export const maxRequestLength = 6000;
export const maxAnnotationLength = 1200;
export const maxAnnotatedPlans = 4;
export const annotation = v.object({
  sourceTurnId: v.optional(v.id("agentTurns")),
  pageId: v.string(),
  sectionId: v.optional(v.string()),
  commandIndex: v.optional(v.number()),
  label: v.string(),
  text: v.string(),
});
export type Annotation = Infer<typeof annotation>;
export type AnnotationTarget = Omit<Annotation, "text">;

export function annotationSources(notes: Annotation[] = []) {
  return new Set(notes.flatMap((note) => note.sourceTurnId ? [note.sourceTurnId] : []));
}

export function annotationKey({ sourceTurnId, pageId, sectionId, commandIndex }: AnnotationTarget) {
  return JSON.stringify([sourceTurnId, pageId, sectionId, commandIndex]);
}

export function requestLength(text: string, annotations: Annotation[] = []) {
  return annotations.reduce((length, note) => length + note.text.length + note.label.length, text.trim().length);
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

export function validateAnnotations(plan: AgentPlan, notes: Annotation[]) {
  const keys = new Set<string>();
  for (const note of notes) {
    const key = annotationKey(note);
    if (!hasTarget(plan, note) || keys.has(key)) {
      throw new ConvexError("Cette annotation ne correspond pas au découpage ou existe déjà.");
    }
    if (!note.label.trim() || note.label.length > 360 || !note.text.trim() || note.text.length > maxAnnotationLength) {
      throw new ConvexError("Vérifiez la longueur de l’annotation.");
    }
    keys.add(key);
  }
}
