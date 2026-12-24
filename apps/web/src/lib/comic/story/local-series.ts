import { plotSchema, type StoryPlan } from "@my-better-t-app/backend/story-plan";
import { readLocalValue, writeLocalValue } from "@/lib/local-storage";

const changed = "trame:series-plot";
export function subscribeToSeries(listener: () => void) {
  window.addEventListener(changed, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(changed, listener);
    window.removeEventListener("storage", listener);
  };
}

export function readSeries(key?: string) {
  return key ? readLocalValue("trame:series:" + key) : null;
}

export function parseSeries(value: string | null) {
  if (!value) return;
  try {
    const { revision, plan } = JSON.parse(value);
    if (Number.isSafeInteger(revision) && revision > 0) return { revision: Number(revision), plan: plotSchema.parse(plan) };
  } catch { return; }
}

export function writeSeries(key: string, revision: number, plan: StoryPlan) {
  const prior = readSeries(key);
  if (prior && parseSeries(prior)?.revision !== revision) throw new Error("Cette série a changé sur cet appareil.");
  const value = JSON.stringify({ revision: revision + 1, plan });
  if (!writeLocalValue("trame:series:" + key, value)) throw new Error("Espace local indisponible.");
  window.dispatchEvent(new window.Event(changed));
  return revision + 1;
}
