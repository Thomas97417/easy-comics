import { z } from "zod";
import { proposalErrors } from "../../agent/proposal-errors";
import { proposeBoard, type StoryEdit } from "../../agent/story-edits";
import { emptyPlan, type StoryPlan } from "../../story-plan";
import type { Doc } from "../_generated/dataModel";

export const chapterFields = {
  targetChapter: z.number().int().min(1).max(9999).optional(),
  chapterAction: z.enum(["auto", "create", "open"]).optional(),
  chapterTitle: z.string().trim().min(1).max(100).optional(),
};

type Destination = z.infer<z.ZodObject<typeof chapterFields>>;
type Workspace = Doc<"agentTurns">["workspace"];
type Plans = { chapter?: StoryPlan; series?: StoryPlan };

export function chapterContext(workspace: Workspace) {
  // An older failed turn may still have the shared board, without a directory.
  const directory = workspace?.chapters;
  // Les clés des brouillons et les identifiants du compte ne partent jamais au modèle.
  const chapters = directory ? { published: directory.published, drafts: directory.drafts, complete: directory.complete }
    : workspace?.chapter ? { complete: false } : undefined;
  return {
    chapterNumber: workspace?.chapterNumber ?? (chapters && !workspace?.seriesId ? 1 : undefined),
    chapters,
    attached: !!workspace?.seriesId,
    canCreateSeries: !workspace?.seriesId && directory?.members?.length ? true : undefined,
    canAttachSeries: !workspace?.seriesId && directory?.members?.length && directory.attach ? true : undefined,
  };
}

// Only the tool receives the field path. The activity log keeps a fixed,
// public diagnostic, even if a model changes its private IDs on every retry.
export class ChapterFieldError extends Error {
  constructor(message: string, readonly field: string) { super(message); }
}

// Another chapter is append-only. Scope every temporary ID to this batch
// before generating links, even when the model omitted the "new:" prefix.
function chapterAdditions(edit: StoryEdit, target: number, chapter: StoryPlan, series?: StoryPlan): StoryEdit {
  const main = emptyPlan.threads[0].id;
  const existing = new Set([main]);
  for (const plan of [chapter, series]) {
    if (plan) for (const item of [...plan.threads, ...plan.beats]) existing.add(item.id);
  }
  const threadIds = new Map([[main, main]]);
  const cardIds = new Map<string, string>();
  function declare(ids: Map<string, string>, id: string, field: string, conflict: string) {
    if (existing.has(id)) throw new ChapterFieldError(conflict, field);
    if (!id.trim()) throw new ChapterFieldError(proposalErrors.id, field);
    if (threadIds.has(id) || cardIds.has(id)) throw new ChapterFieldError(proposalErrors.duplicate, field);
    const alias = "new:" + (threadIds.size + cardIds.size);
    ids.set(id, alias);
    return alias;
  }
  // The main thread already exists, including in an empty chapter. Repeating
  // it in threads never authorizes renaming or replacing the destination's main thread.
  const threads = edit.threads.flatMap((thread, index) => thread.id === main ? [] : [{
    ...thread, id: declare(threadIds, thread.id, `threads[${index}].id`, proposalErrors.destinationThread),
  }]);
  const nodes = edit.nodes.map(({ pageId, chapter: number, thread, ...node }, index) => {
    const field = `nodes[${index}]`;
    if (pageId?.trim()) throw new ChapterFieldError(proposalErrors.destinationPage, field + ".pageId");
    if (number && number !== target) throw new ChapterFieldError(proposalErrors.destinationNumber, field + ".chapter");
    const lane = threadIds.get(thread ?? main);
    if (!lane) throw new ChapterFieldError(proposalErrors.destinationLane, field + ".thread");
    return { ...node, thread: lane, id: declare(cardIds, node.id, field + ".id", proposalErrors.destinationNode) };
  });
  function endpoint(id: string, field: string) {
    const alias = cardIds.get(id);
    if (!alias) throw new ChapterFieldError(proposalErrors.destinationLink, field);
    return alias;
  }
  const links = edit.links.map(({ from, to, relation }, index) => ({
    from: endpoint(from, `links[${index}].from`), to: endpoint(to, `links[${index}].to`), relation,
  }));
  return { ...edit, threads, nodes, links };
}

// A number is the only address the model can supply. Resolve the real project
// in the author's studio, where both unsaved drafts and published chapters exist.
export function proposeDestination(workspace: Workspace, { chapter, series }: Plans, edit: StoryEdit,
  { targetChapter, chapterAction = "auto", chapterTitle }: Destination) {
  const source = chapterContext(workspace).chapterNumber;
  if (!targetChapter || edit.scope !== "chapter" || !workspace?.chapter || !chapter || !source)
    throw new Error(proposalErrors.destination);
  if (targetChapter === source) throw new Error(proposalErrors.current);
  const additions = chapterAdditions(edit, targetChapter, chapter, series);
  return proposeBoard(emptyPlan, additions, { pages: [], series, chapterNumber: targetChapter }, {
    number: targetChapter, source, title: chapterTitle, action: chapterAction, draftKey: crypto.randomUUID(),
  });
}
