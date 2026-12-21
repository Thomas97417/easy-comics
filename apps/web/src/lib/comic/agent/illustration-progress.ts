import type { Operation } from "@my-better-t-app/backend/agent/activity";

const defaultDurationMs = 20_000;
const sampleSize = 5;

// Messages and operations are ordered oldest first. A retry can change the model mid-turn.
export function illustrationDurationMs(turns: { operations?: Operation[] }[], model: string) {
  let total = 0;
  let count = 0;
  for (let i = turns.length - 1; i >= 0 && count < sampleSize; i--) {
    const operations = turns[i].operations ?? [];
    for (let j = operations.length - 1; j >= 0 && count < sampleSize; j--) {
      const op = operations[j];
      if (op.tool !== "illustration" || op.model !== model || op.status !== "done") continue;
      if (op.durationMs === undefined || !Number.isFinite(op.durationMs) || op.durationMs <= 0) continue;
      total += op.durationMs;
      count++;
    }
  }
  return count ? total / count : defaultDurationMs;
}

export function estimatedIllustrationFraction(elapsedMs: number, durationMs: number) {
  // Leave the last tenth of each image for confirmation from the server.
  return 0.9 * (1 - Math.exp(-2 * Math.max(0, elapsedMs) / durationMs));
}
