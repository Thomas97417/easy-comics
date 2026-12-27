import type { Doc, Id } from "../convex/_generated/dataModel";

type Turn = Doc<"agentTurns">;
type Direction = NonNullable<Turn["direction"]>;

export function pendingRetouch(turn: Pick<Turn, "status" | "direction">) {
  if (turn.status === "drawing" && turn.direction?.stage === "review")
    return turn.direction.issues?.find(issue => issue.approved && !issue.replacement);
}

// A purchased alternative remains selectable even if uploading the previews
// or comparing them failed. Never race an in-flight comparison.
export function canSelectAfter(direction?: Direction) {
  return !!direction?.plan && (direction.stage === "complete" ||
    (direction.stage === "proposed" || direction.stage === "failed" || direction.stage === "paused") &&
    !!direction.issues?.some(issue => issue.replacement));
}

// Keep A intact until the author applies B. Stop the batch at the first
// failure, retaining every completed alternative for comparison.
export function retouchResult(turn: Turn, image: number, result: { file: Id<"agentFiles"> } | { error: string }) {
  const current = turn.direction;
  if (!current?.issues) throw new Error("Raccord introuvable.");
  const issues = current.issues.map(issue =>
    issue.image === image && "file" in result ? { ...issue, replacement: result.file } : issue);
  const done = "error" in result || !issues.some(issue => issue.approved && !issue.replacement);
  const plan = current.plan ?? (issues.some(issue => issue.replacement) ? turn.plan : undefined);
  const direction: Direction = {
    ...current, issues, plan,
    stage: !done ? "review" : plan ? "proposed" : "complete",
    retouchError: "error" in result ? result.error : undefined,
  };
  return { direction, done };
}

export function correctedImages(turn: Pick<Turn, "direction" | "outputs">) {
  const outputs = [...turn.outputs];
  for (const issue of turn.direction?.issues ?? []) {
    if (issue.replacement) outputs[issue.image - 1] = issue.replacement;
  }
  return outputs;
}
