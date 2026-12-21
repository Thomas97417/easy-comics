import type { Operation } from "@my-better-t-app/backend/agent/activity";
import { z } from "zod";
import { readLocalValue, writeLocalValue } from "@/lib/local-storage";

const defaultDurationMs = 20_000;
const sampleSize = 5;
const historySchema = z.array(z.object({
  id: z.string().min(1),
  completedAt: z.number().nonnegative(),
  durationMs: z.number().positive(),
})).max(sampleSize);
type Sample = z.infer<typeof historySchema>[number];
type TimedTurn = { _id: string; operations?: Operation[] };

function storageKey(owner: string, model: string) {
  return `trame:studio:illustration-times:v1:${owner}:${model}`;
}

function completedIllustrations(turns: TimedTurn[]) {
  const models = new Map<string, Sample[]>();
  for (const turn of turns) {
    for (const op of turn.operations ?? []) {
      // A retry can change the model mid-turn. Only the successful attempt counts.
      if (op.tool !== "illustration" || op.status !== "done" || !op.model) continue;
      const { durationMs, startedAt } = op;
      if (durationMs === undefined || durationMs <= 0 || !Number.isFinite(startedAt + durationMs)) continue;
      const samples = models.get(op.model) ?? [];
      samples.push({ id: `${turn._id}:${op.image}`, completedAt: startedAt + durationMs, durationMs });
      models.set(op.model, samples);
    }
  }
  return models;
}

function parseHistory(stored: string | null): Sample[] {
  if (!stored) return [];
  try {
    return historySchema.safeParse(JSON.parse(stored)).data ?? [];
  } catch {
    return [];
  }
}

// Conversations can be opened in any order, including ones already recorded on this device.
function latestSamples(current: Sample[], stored: string | null) {
  const byId = new Map(parseHistory(stored).map(entry => [entry.id, entry]));
  for (const entry of current) byId.set(entry.id, entry);
  return [...byId.values()]
    .sort((a, b) => b.completedAt - a.completedAt || a.id.localeCompare(b.id))
    .slice(0, sampleSize);
}

export function rememberIllustrationDurations(turns: TimedTurn[], owner: string) {
  for (const [model, samples] of completedIllustrations(turns)) {
    const key = storageKey(owner, model);
    const saved = readLocalValue(key);
    const updated = JSON.stringify(latestSamples(samples, saved));
    if (updated !== saved) writeLocalValue(key, updated);
  }
}

export function illustrationDurationMs(turns: TimedTurn[], model: string, owner?: string) {
  // The next image may start rendering before the effect saves the previous one.
  const current = completedIllustrations(turns).get(model) ?? [];
  const samples = latestSamples(current, owner ? readLocalValue(storageKey(owner, model)) : null);
  if (!samples.length) return defaultDurationMs;
  return samples.reduce((sum, entry) => sum + entry.durationMs, 0) / samples.length;
}

export function estimatedIllustrationFraction(elapsedMs: number, durationMs: number) {
  // Leave the last tenth of each image for confirmation from the server.
  return 0.9 * (1 - Math.exp(-2 * Math.max(0, elapsedMs) / durationMs));
}
