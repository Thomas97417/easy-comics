import { paginationOptsValidator } from "convex/server";
import { v } from "convex/values";
import type { Doc } from "./_generated/dataModel";
import { internalMutation, internalQuery, query, type QueryCtx } from "./_generated/server";
import { authComponent } from "./auth";

function projectSummary(project: Doc<"comicProjects">) {
  return {
    _id: project._id,
    draftKey: project.draftKey,
    title: project.title,
    pageCount: project.pageCount,
    revision: project.revision,
    updatedAt: project.updatedAt,
    publicationId: project.publicationId,
    ownerId: project.ownerId,
  };
}

async function findOwnedProject(ctx: QueryCtx, rawId: string, ownerId: string) {
  const id = ctx.db.normalizeId("comicProjects", rawId);
  const project = id && await ctx.db.get(id);
  return project && project.ownerId === ownerId ? project : null;
}

function findProjectByDraft(ctx: QueryCtx, ownerId: string, draftKey: string) {
  return ctx.db.query("comicProjects")
    .withIndex("by_owner_and_draft", (q) => q.eq("ownerId", ownerId).eq("draftKey", draftKey))
    .unique();
}

export const listMine = query({
  args: {
    paginationOpts: paginationOptsValidator,
    visibility: v.optional(v.union(v.literal("public"), v.literal("private"))),
  },
  handler: async (ctx, { paginationOpts, visibility }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return { page: [], isDone: true, continueCursor: "" };
    let projects = ctx.db.query("comicProjects")
      .withIndex("by_owner_and_update", (q) => q.eq("ownerId", user._id))
      .order("desc");
    if (visibility === "public") {
      projects = projects.filter((q) => q.neq(q.field("publicationId"), undefined));
    } else if (visibility === "private") {
      projects = projects.filter((q) => q.eq(q.field("publicationId"), undefined));
    }
    const result = await projects.paginate(paginationOpts);
    return { ...result, page: result.page.map(projectSummary) };
  },
});

export const getMine = query({
  args: { projectId: v.string() },
  handler: async (ctx, { projectId }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    const project = user && await findOwnedProject(ctx, projectId, user._id);
    return project ? projectSummary(project) : null;
  },
});

export const getMineByDraft = query({
  args: { draftKey: v.string() },
  handler: async (ctx, { draftKey }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    const project = user && await findProjectByDraft(ctx, user._id, draftKey);
    return project ? project._id : null;
  },
});

export const getOwned = internalQuery({
  args: { ownerId: v.string(), projectId: v.string() },
  handler: (ctx, { projectId, ownerId }) => findOwnedProject(ctx, projectId, ownerId),
});

export const store = internalMutation({
  args: {
    ownerId: v.string(),
    draftKey: v.string(),
    title: v.string(),
    pageCount: v.number(),
    original: v.id("_storage"),
    revision: v.number(),
  },
  handler: async (ctx, args) => {
    const { ownerId, draftKey, original, revision, title, pageCount } = args;
    const project = await findProjectByDraft(ctx, ownerId, draftKey);

    if (project) {
      const [current, upload] = await Promise.all([
        ctx.db.system.get(project.original),
        ctx.db.system.get(original),
      ]);
      if (current && upload && current.sha256 === upload.sha256) {
        return { project: projectSummary(project), usedUpload: false };
      }
    }

    if (revision !== (project?.revision ?? 0)) return null;
    const updates = { title, pageCount, original, revision: revision + 1, updatedAt: Date.now() };
    if (project) {
      await ctx.db.patch(project._id, updates);
      await ctx.storage.delete(project.original);
      return { project: projectSummary({ ...project, ...updates }), usedUpload: true };
    }
    const projectId = await ctx.db.insert("comicProjects", { ownerId, draftKey, ...updates });
    const created = (await ctx.db.get(projectId))!;
    return { project: projectSummary(created), usedUpload: true };
  },
});
