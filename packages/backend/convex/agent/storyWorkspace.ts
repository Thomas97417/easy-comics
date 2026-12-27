import { ConvexError, type Infer } from "convex/values";
import { plotSchema } from "../../story-plan";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { storyInput } from "./tables";

type Turn = Doc<"agentTurns">;

export async function storeBoards(
  ctx: MutationCtx, scope: Pick<Turn, "draftKey" | "ownerId">, input: Infer<typeof storyInput>,
) {
  const { chapterNumber } = input;
  if (chapterNumber !== undefined && (!Number.isSafeInteger(chapterNumber) || chapterNumber < 1))
    throw new ConvexError("Numéro de chapitre invalide.");
  async function save(area: "chapter" | "series") {
    const data = input[area];
    if (data === undefined) return;
    if (new TextEncoder().encode(data).length > 500_000)
      throw new ConvexError("Trame trop volumineuse. Désactivez son partage dans Références.");
    let parsed;
    try { parsed = plotSchema.parse(JSON.parse(data)); }
    catch { throw new ConvexError("Trame illisible. Vérifiez les cartes et leurs liens."); }
    if (area === "series" && parsed.beats.some(beat => beat.pageId !== undefined))
      throw new ConvexError("Une carte de série ne peut pas cibler une page.");
    const { ownerId, draftKey } = scope;
    return ctx.db.insert("agentStoryBoards", { ownerId, draftKey, data: JSON.stringify(parsed) });
  }
  return { chapter: await save("chapter"), series: await save("series"), chapterNumber };
}

export async function loadBoards(ctx: QueryCtx, turn: Turn) {
  const { chapter, series } = turn.workspace ?? {};
  return {
    chapter: chapter && (await ctx.db.get(chapter))?.data,
    series: series && (await ctx.db.get(series))?.data,
  };
}

export async function discardBoards(ctx: MutationCtx, turn: Turn) {
  if (!turn.workspace) return;
  const { chapter, series, ...workspace } = turn.workspace;
  if (chapter) await ctx.db.delete(chapter);
  if (series) await ctx.db.delete(series);
  return workspace;
}
