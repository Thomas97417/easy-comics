import { ConvexError, type Infer } from "convex/values";
import { plotSchema } from "../../story-plan";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { storyInput } from "./tables";
import { isUuid } from "./access";

type Turn = Doc<"agentTurns">;

export async function storeBoards(
  ctx: MutationCtx, scope: Pick<Turn, "draftKey" | "ownerId">, input: Infer<typeof storyInput>,
) {
  const { chapterNumber, chapters } = input;
  if (chapterNumber !== undefined && (!Number.isSafeInteger(chapterNumber) || chapterNumber < 1))
    throw new ConvexError("Numéro de chapitre invalide.");
  if (chapters && (chapters.drafts.length > 200 || !Number.isSafeInteger(chapters.published) || chapters.published < 0 ||
      chapters.drafts.some(n => !Number.isSafeInteger(n) || n < 1 || n > 9999)))
    throw new ConvexError("Liste de chapitres invalide.");
  if (chapters?.members) {
    const members = chapters.members;
    if (!input.series || !input.chapter || !chapters.complete || chapters.published || !members.length ||
        members.length !== chapters.drafts.length || new Set(members.map(m => m.draftKey)).size !== members.length ||
        !members.some(m => m.draftKey === scope.draftKey && m.number === (chapterNumber ?? 1)) ||
        members.some((m, i) => !isUuid(m.draftKey) || !chapters.drafts.includes(m.number) ||
          (i && m.number <= members[i - 1].number) || !m.title.trim() || m.title.length > 200 ||
          (m.projectId !== undefined ? !m.projectId || !Number.isSafeInteger(m.revision) || !m.revision || m.revision < 1 :
            m.revision !== undefined))) throw new ConvexError("Vérifiez les brouillons à rattacher.");
  }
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
  return { chapter: await save("chapter"), series: await save("series"), chapterNumber, chapters };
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
  const { chapter, series, chapters: _chapters, ...workspace } = turn.workspace;
  if (chapter) await ctx.db.delete(chapter);
  if (series) await ctx.db.delete(series);
  return workspace;
}
