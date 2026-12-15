import { ConvexError, v, type Infer } from "convex/values";
import type { AgentContext } from "../../agent/commands";
import {
  maxNarrativeExcerpt, maxNarrativePreviews, maxNarrativeSummary, maxNarrativeText, narrativeTargets,
} from "../../agent/narrative";
import type { Doc } from "../_generated/dataModel";
import { mutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import { comicText } from "../comics/shared";
import { rateLimiter } from "../rateLimits";
import { identity, owned } from "./access";
import type { narrativeInput, narrativeNote } from "./tables";

type Scope = Pick<Doc<"agentMemories">, "ownerId" | "draftKey">;

export function memoryFor(ctx: QueryCtx, { ownerId, draftKey }: Scope) {
  return ctx.db.query("agentMemories")
    .withIndex("by_draft", (q) => q.eq("ownerId", ownerId).eq("draftKey", draftKey))
    .unique();
}

export const correct = mutation({
  args: {
    draftKey: v.string(), pageId: v.string(), fingerprint: v.string(), previous: v.string(), summary: v.string(),
  },
  handler: async (ctx, { draftKey, pageId, fingerprint, previous, summary }) => {
    const scope = await identity(ctx, draftKey);
    await rateLimiter.limit(ctx, "agentEdit", { key: scope.ownerId, throws: true });
    const memory = await memoryFor(ctx, scope);
    const entry = memory?.pages.find((p) => p.pageId === pageId);
    if (!memory || !entry || entry.fingerprint !== fingerprint || entry.summary !== previous) {
      throw new ConvexError("Cette page ou son résumé a changé. Rouvrez la mémoire narrative.");
    }
    const text = comicText(summary, maxNarrativeSummary, "Le résumé", true);
    const pages = memory.pages.map((p) => p === entry ? { ...p, summary: text, corrected: true } : p);
    await ctx.db.patch(memory._id, { pages });
  },
});

// The editor supplies the live pages (including unsaved changes), never the saved summaries.
// Freeze the relevant part of the shared memory for this turn and its retries.
export async function snapshotNarrative(
  ctx: MutationCtx, { ownerId, draftKey }: Scope, project: AgentContext, input: Infer<typeof narrativeInput>[],
) {
  const active = project.pages.findIndex((p) => p.id === project.active);
  const positions = new Map(project.pages.map((p, index) => [p.id, index]));
  const previews = input.flatMap((p) => p.preview ? [p.preview] : []);
  if (active < 0 || input.length > active + 1 || previews.length > maxNarrativePreviews ||
      new Set(previews).size !== previews.length ||
      input.reduce((n, p) => n + p.excerpt.length, 0) > maxNarrativeText) {
    throw new ConvexError("Mémoire narrative invalide ou trop volumineuse.");
  }
  let previous = -1;
  for (const p of input) {
    const index = positions.get(p.pageId);
    if (index === undefined || index <= previous || index > active ||
        !/^[a-f0-9]{64}$/.test(p.fingerprint) || p.excerpt.length > maxNarrativeExcerpt) {
      throw new ConvexError("Page de mémoire narrative invalide.");
    }
    previous = index;
  }
  await Promise.all(previews.map((id) => owned(ctx, { ownerId, draftKey }, id)));
  const memory = await memoryFor(ctx, { ownerId, draftKey });
  const saved = new Map(memory?.pages.map((p) => [p.pageId, p]));
  const snapshot = input.map((p) => {
    const prior = saved.get(p.pageId);
    const match = prior?.fingerprint === p.fingerprint ? prior : undefined;
    return { ...p, page: positions.get(p.pageId)! + 1, summary: match?.summary, corrected: match?.corrected };
  });

  // Preserve later pages when navigating back. Remove deleted and newly empty pages.
  const current = new Map(snapshot.map((p) => [p.pageId, p]));
  const pages = project.pages.flatMap(({ id }, index) => {
    const prior = saved.get(id);
    if (index > active) return prior ? [prior] : [];
    const entry = current.get(id);
    if (!entry) return [];
    const { pageId, fingerprint, summary, corrected } = entry;
    const preview = entry.preview ?? (prior?.fingerprint === fingerprint ? prior.preview : undefined);
    return [{ pageId, fingerprint, summary, corrected, preview }];
  });
  if (memory) {
    if (pages.length !== memory.pages.length || pages.some((p, i) => {
      const old = memory.pages[i];
      return p.pageId !== old.pageId || p.fingerprint !== old.fingerprint || p.preview !== old.preview;
    })) await ctx.db.patch(memory._id, { pages });
  } else if (pages.length) {
    await ctx.db.insert("agentMemories", { ownerId, draftKey, pages });
  }
  return snapshot;
}

export async function rememberNarrative(ctx: MutationCtx, turn: Doc<"agentTurns">, notes: Infer<typeof narrativeNote>[]) {
  const targets = new Set(narrativeTargets(turn.narrative));
  if (!targets.size || !notes.length) return;
  const memory = await memoryFor(ctx, turn);
  if (!memory) return;
  const byPage = new Map(turn.narrative?.map((p) => [p.pageId, p]));
  const pages = memory.pages.map((saved) => {
    const source = byPage.get(saved.pageId);
    // Another conversation may have already summarized or replaced this page.
    if (saved.summary || !source || !targets.has(source.page) || saved.fingerprint !== source.fingerprint) return saved;
    const summary = notes.find((n) => n.page === source.page)?.summary.trim().slice(0, maxNarrativeSummary);
    return summary ? { ...saved, summary } : saved;
  });
  if (pages.some((p, i) => p !== memory.pages[i])) await ctx.db.patch(memory._id, { pages });
}
