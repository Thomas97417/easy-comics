import { ConvexError, v, type Infer } from "convex/values";
import { contextSchema, type AgentContext } from "../../agent/commands";
import {
  maxNarrativeExcerpt, maxNarrativePreviews, maxNarrativeSummary, maxNarrativeText, narrativeTargets, pageMemory,
} from "../../agent/narrative";
import { maxComicPages } from "../../comic-file";
import type { Doc } from "../_generated/dataModel";
import { mutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import { comicText } from "../comics/shared";
import { rateLimiter } from "../rateLimits";
import { identity, owned } from "./access";
import type { narrativeInput, narrativeNote } from "./tables";

type Scope = Pick<Doc<"agentMemories">, "ownerId" | "draftKey">;
const pageFingerprint = /^[a-f0-9]{64}$/;

export function memoryFor(ctx: QueryCtx, { ownerId, draftKey }: Scope) {
  return ctx.db.query("agentMemories")
    .withIndex("by_draft", (q) => q.eq("ownerId", ownerId).eq("draftKey", draftKey))
    .unique();
}

export const correct = mutation({
  args: {
    draftKey: v.string(), pageId: v.string(), fingerprint: v.string(), summary: v.string(),
    previousFingerprint: v.optional(v.string()), previous: v.optional(v.string()),
  },
  handler: async (ctx, { draftKey, pageId, fingerprint, previousFingerprint, previous, summary }) => {
    const scope = await identity(ctx, draftKey);
    await rateLimiter.limit(ctx, "agentEdit", { key: scope.ownerId, throws: true });
    if (!contextSchema.shape.active.safeParse(pageId).success || !pageFingerprint.test(fingerprint)) {
      throw new ConvexError("Page de mémoire narrative invalide.");
    }
    const text = comicText(summary, maxNarrativeSummary, "Le résumé", true);
    const memory = await memoryFor(ctx, scope);
    const pages = memory?.pages.slice() ?? [];
    const index = pages.findIndex((p) => p.pageId === pageId);
    const entry = pages[index];
    // An excerpt can come from an unsent page or a newer version of a saved page.
    // Older clients correcting a summary only send the current fingerprint.
    const expected = previousFingerprint ?? (previous !== undefined ? fingerprint : undefined);
    if (entry?.fingerprint !== expected || entry?.summary !== previous) {
      throw new ConvexError("Cette page ou son résumé a changé. Annulez puis rouvrez le résumé.");
    }
    if (!entry && pages.length >= maxComicPages) {
      throw new ConvexError("La mémoire est pleine. Envoyez une demande pour actualiser la liste des pages.");
    }
    pages[index < 0 ? pages.length : index] = {
      pageId, fingerprint, summary: text, corrected: true,
      preview: entry?.fingerprint === fingerprint ? entry.preview : undefined,
    };
    if (memory) await ctx.db.patch(memory._id, { pages });
    else await ctx.db.insert("agentMemories", { ...scope, pages });
  },
});

// The editor supplies the live pages (including unsaved changes), never the saved summaries.
// Freeze the relevant part of the shared memory for this turn and its retries.
export async function snapshotNarrative(
  ctx: MutationCtx, { ownerId, draftKey }: Scope, project: AgentContext, input: Infer<typeof narrativeInput>[],
) {
  const active = project.pages.findIndex((p) => p.id === project.active);
  const end = project.memoryScope === "chapter" ? project.pages.length - 1 : active;
  const positions = new Map(project.pages.map((p, index) => [p.id, index]));
  const previews = input.flatMap((p) => p.preview ? [p.preview] : []);
  if (active < 0 || positions.size !== project.pages.length || input.length > end + 1 || previews.length > maxNarrativePreviews ||
      new Set(previews).size !== previews.length ||
      input.reduce((n, p) => n + p.excerpt.length, 0) > maxNarrativeText) {
    throw new ConvexError("Mémoire narrative invalide ou trop volumineuse.");
  }
  let previous = -1;
  for (const p of input) {
    const index = positions.get(p.pageId);
    if (index === undefined || index <= previous || index > end ||
        !pageFingerprint.test(p.fingerprint) || p.excerpt.length > maxNarrativeExcerpt) {
      throw new ConvexError("Page de mémoire narrative invalide.");
    }
    previous = index;
  }
  await Promise.all(previews.map((id) => owned(ctx, { ownerId, draftKey }, id)));
  const memory = await memoryFor(ctx, { ownerId, draftKey });
  const saved = new Map(memory?.pages.map((p) => [p.pageId, p]));
  const snapshot = input.map((p) => {
    const match = pageMemory(saved.get(p.pageId), p.fingerprint);
    return { ...p, page: positions.get(p.pageId)! + 1, summary: match?.summary, corrected: match?.corrected };
  });

  // Keep author summaries for temporarily empty pages without sending them to the agent.
  const current = new Map(snapshot.map((p) => [p.pageId, p]));
  const pages = project.pages.flatMap(({ id }, index) => {
    const prior = saved.get(id);
    if (index > end) return prior ? [prior] : [];
    const entry = current.get(id);
    if (!entry) return prior?.corrected ? [{ ...prior, preview: undefined }] : [];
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
