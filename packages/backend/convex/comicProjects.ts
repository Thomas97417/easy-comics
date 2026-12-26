import { receive } from "./files/uploads";
import { organize } from "./files/organize";
import { folders } from "./files/paths";
import { deleteFile, discard, resolveFile, storeFile } from "./files/storage";
import { fileId } from "./files/model";
import { paginationOptsValidator } from "convex/server";
import { ConvexError, v } from "convex/values";
import { hasJpegSignature, maxComicTitleLength, maxThumbnailSize } from "../comic-file";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import { action, internalAction, internalMutation, internalQuery, mutation, query, type QueryCtx } from "./_generated/server";
import { authComponent } from "./auth";
import { recordCreations } from "./comicCreations";
import { syncSeriesCatalog } from "./comics/seriesCatalog";
import { comicText, findProjectByDraft, publicationCover, requireComicUser } from "./comics/shared";
import { shareSavedCards } from "./agent/cardSeries";
import { beforeDraftChange, releaseOriginal, restoreVersion } from "./comics/versions";
import { getViewCounter } from "./comics/views";
import { setChapterPublished } from "./comics/visibility";
import { rateLimiter } from "./rateLimits";
import { moveProject } from "./comics/projectLifecycle";
import { purgeChapterData, purgeDraftData, purgeHistory } from "./comics/purge";

function projectSummary(project: Doc<"comicProjects">) {
  return {
    _id: project._id,
    draftKey: project.draftKey,
    folder: project.folder,
    title: project.title,
    draftDescription: project.draftDescription,
    pageCount: project.pageCount,
    webtoon: project.webtoon,
    targetSeries: project.targetSeries,
    scheduledAt: project.scheduled?.at,
    scheduledTitle: project.scheduled?.title,
    scheduledRevision: project.scheduled?.revision,
    publicationVersion: project.publicationId ? project.publicationVersion ?? 1 : undefined,
    publishedRevision: project.publishedRevision ?? (project.publicationId && project.revision === 1 ? 1 : undefined),
    revision: project.revision,
    archiveRevision: project.archiveRevision,
    hasThumbnail: !!project.thumbnail,
    updatedAt: project.updatedAt,
    publicationId: project.publicationId,
    publicationIsPrivate: project.publicationIsPrivate,
    ownerId: project.ownerId,
  };
}

async function projectPublication(ctx: QueryCtx, project: Doc<"comicProjects">) {
  if (!project.publicationId) return null;
  const chapter = await ctx.db.get(project.publicationId);
  if (!chapter) return null;
  const [series, info, stats] = await Promise.all([
    chapter.seriesId ? ctx.db.get(chapter.seriesId) : null,
    publishedInfo(ctx, chapter),
    chapterStats(ctx, chapter),
  ]);
  return {
    ...info,
    ...stats,
    seriesTitle: series?.title,
    chapter: chapter.chapter,
    genre: chapter.genre ?? (series?.tags ? series.tags[0] : series?.genre),
  };
}

async function chapterStats(ctx: QueryCtx, chapter: Doc<"publications">) {
  const [views, stats] = await Promise.all([
    getViewCounter(ctx, chapter._id),
    chapter.webtoon ? ctx.db.query("episodeStats")
      .withIndex("by_publication", (q) => q.eq("publicationId", chapter._id)).unique() : null,
  ]);
  return {
    readingStats: stats ? { started: stats.started, halfway: stats.halfway, finished: stats.finished } : undefined,
    viewCount: views?.count ?? 0,
    likeCount: chapter.likeCount,
    commentCount: chapter.commentCount,
  };
}

async function findOwnedProject(ctx: QueryCtx, rawId: string, ownerId: string) {
  const id = ctx.db.normalizeId("comicProjects", rawId);
  const project = id && await ctx.db.get(id);
  return project && !project.folder && project.ownerId === ownerId ? project : null;
}

export const listMine = query({
  args: {
    paginationOpts: paginationOptsValidator,
    webtoon: v.optional(v.boolean()),
    visibility: v.optional(v.union(v.literal("public"), v.literal("private"))),
  },
  handler: async (ctx, { paginationOpts, visibility, webtoon }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return { page: [], isDone: true, continueCursor: "" };
    let projects = ctx.db.query("comicProjects")
      .withIndex("by_owner_and_update", (q) => q.eq("ownerId", user._id))
      .order("desc").filter(q => q.eq(q.field("folder"), undefined));
    if (webtoon !== undefined) projects = projects.filter((q) => q.eq(q.field("webtoon"), webtoon || undefined));
    if (visibility) {
      projects = projects.filter((q) => {
        const published = q.and(q.neq(q.field("publicationId"), undefined), q.eq(q.field("publicationIsPrivate"), undefined));
        return visibility === "public" ? published : q.not(published);
      });
    }
    const result = await projects.paginate(paginationOpts);
    const page = await Promise.all(result.page.map(async (project) => ({
      ...projectSummary(project),
      createdAt: project._creationTime,
      publication: await projectPublication(ctx, project),
    })));
    return { ...result, page };
  },
});

export const publicationStats = query({
  args: { projectId: v.id("comicProjects") },
  handler: async (ctx, { projectId }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    const project = user && await findOwnedProject(ctx, projectId, user._id);
    const chapter = project?.publicationId && await ctx.db.get(project.publicationId);
    return chapter ? chapterStats(ctx, chapter) : null;
  },
});

export const calendar = query({
  args: {},
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return [];
    const queue = await ctx.db.query("comicProjects").withIndex("by_owner_and_schedule", (q) =>
      q.eq("ownerId", user._id).gt("scheduled.at", undefined)).take(20);
    return queue.flatMap((project) => project.scheduled ? [{
      projectId: project._id, at: project.scheduled.at, title: project.scheduled.title,
      revision: project.scheduled.revision,
    }] : []);
  },
});

export const setPublished = mutation({
  args: { projectId: v.id("comicProjects"), published: v.boolean(), version: v.optional(v.number()) },
  handler: async (ctx, { projectId, published, version }) => {
    const user = await requireComicUser(ctx);
    const project = await ctx.db.get(projectId);
    if (!project || project.folder || project.ownerId !== user._id) throw new ConvexError("Projet introuvable.");
    const publication = project.publicationId && await ctx.db.get(project.publicationId);
    if (!publication) throw new ConvexError("Publiez d’abord ce projet depuis l’atelier.");
    if (version !== undefined && version !== (project.publicationVersion ?? 1)) {
      throw new ConvexError("La publication a changé. Vérifiez la dernière version.");
    }
    const isPublished = !publication.isPrivate;
    if (isPublished === published) return;

    await rateLimiter.limit(ctx, "creatorEdit", { key: user._id, throws: true });
    await setChapterPublished(ctx, publication, published);
    if (publication.seriesId) await syncSeriesCatalog(ctx, publication.seriesId);
    await ctx.db.patch(projectId, { publicationIsPrivate: published ? undefined : true });
    await recordCreations(ctx, user._id, project.counted ? (published ? 1 : -1) : 0);
  },
});

async function publishedInfo(ctx: QueryCtx, chapter: Doc<"publications">) {
  return { title: chapter.title, description: chapter.description, pageCount: chapter.pages.length,
    cover: chapter.isPrivate ? null : await publicationCover(ctx, chapter, "card") };
}

async function studioProject(ctx: QueryCtx, project: Doc<"comicProjects">) {
  // La série choisie à la publication peut différer de celle du brouillon original.
  const publication = project.publicationId && await ctx.db.get(project.publicationId);
  const seriesId = publication?.seriesId ?? project.scheduled?.seriesId;
  return {
    ...projectSummary(project),
    ...(publication && { live: {
      ...await publishedInfo(ctx, publication),
      ...(!publication.webtoon && (publication.readingDirection === undefined || publication.firstPageAlone === undefined)
        && { missingReadingSettings: true as const }),
    } }),
    ...(seriesId && { seriesId, chapter: publication?.chapter }),
  };
}

// Le sélecteur n’a besoin ni des statistiques de lecture ni du contenu des planches.
export const studioList = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return { page: [], isDone: true, continueCursor: "" };
    const result = await ctx.db.query("comicProjects")
      .withIndex("by_owner_and_update", (q) => q.eq("ownerId", user._id))
      .order("desc").paginate(paginationOpts);
    return { ...result, page: await Promise.all(result.page.map((item) => studioProject(ctx, item))) };
  },
});

export const getMine = query({
  args: { projectId: v.string(), revision: v.optional(v.number()) },
  handler: async (ctx, { projectId, revision }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    const project = user && await findOwnedProject(ctx, projectId, user._id);
    if (!project || (revision !== undefined && project.revision !== revision)) return null;
    return studioProject(ctx, project);
  },
});

export const getMineByDraft = query({
  args: { draftKey: v.string() },
  handler: async (ctx, { draftKey }) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    const project = user && await findProjectByDraft(ctx, user._id, draftKey);
    return project && !project.folder ? project._id : null;
  },
});

export const getOwned = internalQuery({
  args: { ownerId: v.string(), projectId: v.string() },
  handler: (ctx, { projectId, ownerId }) => findOwnedProject(ctx, projectId, ownerId),
});

const revisionRef = { projectId: v.id("comicProjects"), revision: v.number() };
// Réparer un ancien rendu en place sans créer de version ni modifier la visibilité du chapitre.
export const syncReadingSettings = mutation({
  args: {
    ...revisionRef, version: v.number(), readingDirection: v.union(v.literal("ltr"), v.literal("rtl")),
    firstPageAlone: v.boolean(),
  },
  handler: async (ctx, { projectId, revision, version, readingDirection, firstPageAlone }) => {
    const user = await requireComicUser(ctx);
    const project = await findOwnedProject(ctx, projectId, user._id);
    if (!project?.publicationId || project.webtoon || project.revision !== revision ||
        (project.publicationVersion ?? 1) !== version || projectSummary(project).publishedRevision !== revision) {
      throw new ConvexError("Le brouillon doit correspondre à la version publiée.");
    }
    const chapter = await ctx.db.get(project.publicationId);
    if (!chapter || chapter.webtoon || (chapter.readingDirection !== undefined && chapter.firstPageAlone !== undefined)) {
      throw new ConvexError("Cette publication ne nécessite plus de synchronisation.");
    }
    await rateLimiter.limit(ctx, "creatorEdit", { key: user._id, throws: true });
    await ctx.db.patch(chapter._id, { readingDirection, firstPageAlone });
  },
});

export const organizeProject = mutation({
  args: {
    ...revisionRef, operation: v.union(v.literal("archive"), v.literal("trash"), v.literal("restore"), v.literal("purge")),
    version: v.optional(v.number()), scheduledAt: v.optional(v.number()),
  },
  handler: moveProject,
});

export const eraseDraftData = internalMutation({
  args: { ownerId: v.string(), draftKey: v.string(), cursor: v.union(v.string(), v.null()) },
  handler: purgeDraftData,
});

export const eraseChapterData = internalMutation({
  args: { publicationId: v.id("publications") },
  handler: (ctx, { publicationId }) => purgeChapterData(ctx, publicationId),
});

export const eraseHistory = internalMutation({
  args: { projectId: v.id("comicProjects"), keep: v.optional(v.id("publications")) },
  handler: (ctx, { projectId, keep }) => purgeHistory(ctx, projectId, keep),
});

const thumbnailInput = { ...revisionRef, image: v.union(v.bytes(), fileId) };

export const saveThumbnail = mutation({
  args: thumbnailInput,
  handler: async (ctx, { projectId, revision, image }) => {
    const user = await requireComicUser(ctx);
    const project = await findOwnedProject(ctx, projectId, user._id);
    if (!project) throw new ConvexError("Projet introuvable.");
    // Deux appareils peuvent générer la même miniature, ou enregistrer une nouvelle version entre-temps.
    if (project.revision !== revision || project.thumbnail) return;
    if (typeof image !== "string" && (image.byteLength > maxThumbnailSize || !hasJpegSignature(new Uint8Array(image)))) {
      throw new ConvexError("Miniature JPEG invalide ou trop volumineuse.");
    }
    await ctx.scheduler.runAfter(0, internal.comicProjects.uploadThumbnail, { projectId, revision, image, ownerId: user._id });
  },
});

export const uploadThumbnail = internalAction({
  args: { ...thumbnailInput, ownerId: v.string() },
  handler: async (ctx, { projectId, revision, image, ownerId }) => {
    const upload = typeof image === "string" ? (await receive(ctx, ownerId, "thumbnail", [image]))[0] : null;
    const thumbnail = upload?.id ?? await storeFile(ctx, new Blob([image], { type: "image/jpeg" }), folders.projectThumbnail);
    let saved = false;
    try {
      if (upload && !hasJpegSignature(new Uint8Array(await upload.blob.arrayBuffer()))) return;
      saved = await ctx.runMutation(internal.comicProjects.attachThumbnail, { projectId, revision, thumbnail });
    } finally {
      if (!saved) await discard(ctx, thumbnail);
    }
  },
});

export const attachThumbnail = internalMutation({
  args: { ...revisionRef, thumbnail: fileId },
  handler: async (ctx, { projectId, revision, thumbnail }) => {
    const project = await ctx.db.get(projectId);
    if (!project || project.revision !== revision || project.thumbnail) return false;
    await ctx.db.patch(projectId, { thumbnail });
    return true;
  },
});

// Une URL privée de cinq minutes est émise après contrôle du propriétaire.
export const getThumbnail = action({
  args: revisionRef,
  handler: async (ctx, { projectId, revision }): Promise<string | null> => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return null;
    const project = await ctx.runQuery(internal.comicProjects.getOwned, { projectId, ownerId: user._id });
    if (!project?.thumbnail || project.revision !== revision) return null;
    return resolveFile(ctx, project.thumbnail);
  },
});

export const rename = mutation({
  args: { ...revisionRef, title: v.string() },
  handler: async (ctx, { projectId, revision, title }) => {
    const user = await requireComicUser(ctx);
    const project = await findOwnedProject(ctx, projectId, user._id);
    if (!project) throw new ConvexError("Projet introuvable.");
    if (revision !== project.revision) throw new ConvexError("Le brouillon a changé. Vérifiez-le avant de le renommer.");
    const name = comicText(title, maxComicTitleLength, "Le titre", true);
    if (name === project.title) return projectSummary(project);
    await rateLimiter.limit(ctx, "creatorEdit", { key: user._id, throws: true });
    await beforeDraftChange(ctx, project, true);
    await ctx.db.patch(projectId, {
      title: name, revision: revision + 1, archiveRevision: project.archiveRevision ?? revision, updatedAt: Date.now(),
    });
    return projectSummary((await ctx.db.get(projectId))!);
  },
});

export const restore = mutation({
  args: { ...revisionRef, versionId: v.string() },
  handler: async (ctx, { projectId, revision, versionId }) => {
    const user = await requireComicUser(ctx);
    const project = await findOwnedProject(ctx, projectId, user._id);
    if (!project) throw new ConvexError("Projet introuvable.");
    if (revision !== project.revision) throw new ConvexError("Le brouillon a changé. Vérifiez-le avant de restaurer.");
    await rateLimiter.limit(ctx, "creatorEdit", { key: user._id, throws: true });
    const restored = await restoreVersion(ctx, project, versionId);
    await shareSavedCards(ctx, restored);
    return projectSummary(restored);
  },
});

export const store = internalMutation({
  args: {
    ownerId: v.string(),
    draftKey: v.string(),
    title: v.string(),
    pageCount: v.number(),
    slices: v.optional(v.array(v.number())),
    targetSeries: v.optional(v.string()),
    backup: v.optional(v.boolean()),
    original: fileId,
    revision: v.number(),
  },
  handler: async (ctx, args) => {
    const { ownerId, draftKey, original, revision, title, pageCount } = args;
    const project = await findProjectByDraft(ctx, ownerId, draftKey);

    if (project?.folder) return null;
    if (project && project.title === title) {
      const [current, upload] = await Promise.all([
        ctx.db.get(project.original),
        ctx.db.get(original),
      ]);
      if (current && upload && current.sha256 === upload.sha256) {
        return { project: projectSummary(project), usedUpload: false };
      }
    }

    if (revision !== (project?.revision ?? 0)) return null;
    const webtoon = args.slices ? true as const : undefined;
    if (project && project.webtoon !== webtoon) return null;
    const updates = {
      title, pageCount, original, revision: revision + 1, archiveRevision: undefined, updatedAt: Date.now(), thumbnail: undefined,
      webtoon, slices: args.slices, targetSeries: args.targetSeries,
    };
    if (project) {
      await beforeDraftChange(ctx, project, !!args.backup);
      await ctx.db.patch(project._id, updates);
      await organize(ctx, original, folders.project(ownerId, project._id));
      if (project.targetSeries !== updates.targetSeries) await shareSavedCards(ctx, project);
      if (project.scheduled?.revision !== project.revision && !args.backup) await releaseOriginal(ctx, project.original);
      if (project.thumbnail) await deleteFile(ctx, project.thumbnail);
      return { project: projectSummary((await ctx.db.get(project._id))!), usedUpload: true };
    }
    const projectId = await ctx.db.insert("comicProjects", { ownerId, draftKey, ...updates });
    await organize(ctx, original, folders.project(ownerId, projectId));
    if (args.targetSeries) await shareSavedCards(ctx, { ownerId, draftKey });
    await recordCreations(ctx, ownerId);
    const created = (await ctx.db.get(projectId))!;
    return { project: projectSummary(created), usedUpload: true };
  },
});
