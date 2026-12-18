import {
  annotationKey, annotationSources, maxAnnotatedPlans, maxRequestLength, requestLength, type Annotation, type AnnotationTarget,
} from "@my-better-t-app/backend/agent/annotations";

export function annotationIndex(notes: Annotation[], target: AnnotationTarget) {
  const key = annotationKey(target);
  return notes.findIndex((note) => annotationKey(note) === key);
}

// Older chat messages also stored the click coordinates in the label.
export function annotationLabel({ label, studio }: AnnotationTarget) {
  if (!studio?.point) return label;
  const suffix = ` · ${studio.point.x}, ${studio.point.y} px`;
  return label.endsWith(suffix) ? label.slice(0, -suffix.length) : label;
}

export function annotationError(text: string, notes?: Annotation[], invalid?: boolean) {
  if (invalid) return "Complétez les champs vides du découpage.";
  if (annotationSources(notes).size > maxAnnotatedPlans) return "Limitez les annotations à quatre découpages par message.";
  const excess = requestLength(text, notes) - maxRequestLength;
  if (excess > 0) return `Raccourcissez le message ou les annotations de ${excess} caractères.`;
}
