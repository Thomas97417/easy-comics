import { download, fail, headers, json, limitFileRequest } from "../files/http";
import { receive } from "../files/uploads";
import { discard, storeFile } from "../files/storage";
import { folders } from "../files/paths";
import { type FileId } from "../files/model";
import {
  comicFileType,
  hasJpegSignature,
  inspectComicFile,
  maxComicFileSize,
  maxComicTitleLength,
  maxPublicationPageSize,
  maxSynopsisLength,
} from "../../comic-file";
import { internal } from "../_generated/api";
import { httpAction } from "../_generated/server";
import { authComponent } from "../auth";
import { invalidSeriesTags, validSeriesTags } from "../../series-tags";

function revisionParam(url: URL, minimum: number) {
  const raw = url.searchParams.get("revision") ?? "";
  const revision = Number(raw);
  return /^\d+$/.test(raw) && Number.isSafeInteger(revision) && revision >= minimum ? revision : null;
}

function hasOversizedBody(request: Request) {
  return Number(request.headers.get("content-length")) > maxComicFileSize;
}

export const comicFilePreflight = httpAction(async () => new Response(null, { status: 204, headers: headers() }));

export const downloadComicDraft = httpAction(async (ctx, request) => {
  const user = await authComponent.safeGetAuthUser(ctx);
  if (!user) return fail("Connectez-vous pour ouvrir ce projet.", 401);
  const url = new URL(request.url);
  const project = await ctx.runQuery(internal.comicProjects.getOwned, {
    ownerId: user._id,
    projectId: url.searchParams.get("projectId") ?? "",
  });
  if (!project) return fail("Projet introuvable.", 404);
  const versionId = url.searchParams.get("versionId");
  if (!versionId && revisionParam(url, 1) !== project.revision) return fail("La version enregistrée a changé. Réessayez.", 409);
  const limited = await limitFileRequest(ctx, "downloadDraft", user._id);
  if (limited) return limited;
  const source = versionId ? await ctx.runQuery(internal.comics.versions.source, {
    projectId: project._id, versionId, ownerId: user._id,
  }) : project.original;
  if (!source) return fail("Version introuvable.", 404);
  return download(ctx, source);
});

export const uploadComicDraft = httpAction(async (ctx, request) => {
  const user = await authComponent.safeGetAuthUser(ctx);
  if (!user) return fail("Connectez-vous pour enregistrer ce projet.", 401);
  const url = new URL(request.url);
  const draftKey = url.searchParams.get("draftKey") ?? "";
  const revision = revisionParam(url, 0);
  if (revision === null || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(draftKey)) {
    return fail("Référence de projet invalide.", 400);
  }
  if (hasOversizedBody(request)) return fail("Le projet dépasse 80 Mio.", 413);
  const upload = url.searchParams.get("upload");
  if (!upload && request.headers.get("content-type") !== comicFileType) return fail("Format de projet invalide.", 400);

  const limited = await limitFileRequest(ctx, "saveDraft", user._id);
  if (limited) return limited;
  const hint = url.searchParams.get("manifestSize");
  const staged = upload ? await receive(ctx, user._id, "draft", [upload], draftKey,
    hint === null ? undefined : Number(hint)).catch(() => null) : null;
  if (upload && !staged) return fail("Envoi R2 invalide.", 400);
  let original: FileId | undefined = staged?.[0].id;
  let usedUpload = false;
  try {
    const file = staged?.[0].blob ?? await request.blob();
    if (file.size > maxComicFileSize) return fail("Le projet dépasse 80 Mio.", 413);
    const archive = await inspectComicFile(file, staged?.[0].size).catch(() => null);
    if (!archive || (staged && archive.offset !== file.size)) {
      return fail("Le projet est illisible ou contient trop de pages.", 400);
    }
    const { comic } = archive.manifest;
    const title = comic.title.trim();
    if (!title || title.length > maxComicTitleLength) return fail("Donnez au projet un titre de 1 à 120 caractères.", 400);
    original ??= await storeFile(ctx, file, folders.staging);
    const result = await ctx.runMutation(internal.comicProjects.store, {
      ownerId: user._id, draftKey, revision, title, pageCount: comic.pages.length, original,
      slices: archive.slices, targetSeries: comic.targetSeries, backup: url.searchParams.get("backup") === "1",
    });
    if (!result) return fail("Une autre version de ce projet a été enregistrée. Enregistrez une copie pour conserver vos modifications.", 409);
    usedUpload = result.usedUpload;
    return json(result.project);
  } finally {
    if (!usedUpload && original) await discard(ctx, original);
  }
});

async function isPublicationImage(page: Blob | string) {
  if (typeof page === "string" || page.type !== "image/jpeg" || page.size > maxPublicationPageSize) return false;
  const signature = new Uint8Array(await page.slice(0, 3).arrayBuffer());
  return hasJpegSignature(signature);
}

export const publishComic = httpAction(async (ctx, request) => {
  const user = await authComponent.safeGetAuthUser(ctx);
  if (!user) return fail("Connectez-vous pour publier ce projet.", 401);
  const url = new URL(request.url);
  const revision = revisionParam(url, 1);
  const project = await ctx.runQuery(internal.comicProjects.getOwned, {
    projectId: url.searchParams.get("projectId") ?? "",
    ownerId: user._id,
  });
  if (!project) return fail("Projet introuvable.", 404);
  if (revision !== project.revision) return fail("Le projet a été modifié. Rouvrez la fenêtre de publication.", 409);
  if (hasOversizedBody(request)) return fail("La publication dépasse 80 Mio.", 413);

  const limited = await limitFileRequest(ctx, "publish", user._id);
  if (limited) return limited;
  const form = await request.formData().catch(() => null);
  if (!form) return fail("Fichier de publication invalide.", 400);
  const rawDescription = form.get("description");
  const description = typeof rawDescription === "string" ? rawDescription.trim() : "";
  if (description.length > maxSynopsisLength) return fail("Le résumé dépasse 600 caractères.", 400);
  const chapterTitle = form.get("chapterTitle");
  if (chapterTitle !== null && typeof chapterTitle !== "string") return fail("Le titre du chapitre est invalide.", 400);
  const seriesId = form.get("seriesId");
  const seriesTitle = form.get("seriesTitle");
  if (seriesTitle !== null && typeof seriesTitle !== "string") return fail("Le titre de la série est invalide.", 400);
  const direction = form.get("readingDirection");
  const alone = form.get("firstPageAlone");
  if ((direction !== null && direction !== "rtl" && direction !== "ltr") ||
      (alone !== null && alone !== "0" && alone !== "1")) return fail("Réglages de lecture invalides.", 400);
  const tags = form.getAll("tag");
  if (!validSeriesTags(tags)) return fail(invalidSeriesTags, 400);
  const expected = project.slices?.length ?? project.pageCount;
  const count = expected + Number(!!project.webtoon);
  const ids = form.getAll("upload");
  const uploaded: FileId[] = [];
  let usedUpload = false;
  try {
    let images: (Blob | string)[];
    if (ids.length) {
      if (ids.length !== count || !ids.every(id => typeof id === "string")) return fail("Envoi incomplet.", 400);
      const staged = await receive(ctx, user._id, "publication", ids, project.draftKey).catch(() => null);
      if (!staged) return fail("Envoi R2 invalide.", 400);
      uploaded.push(...staged.map(item => item.id));
      images = staged.map(item => item.blob);
    } else {
      images = form.getAll("page");
      if (project.webtoon) images.push(form.get("cover") ?? "");
    }
    if (images.length !== count || !(await Promise.all(images.map(isPublicationImage))).every(Boolean)) {
      return fail("Chaque image doit être un JPEG de 5 Mio maximum.", 400);
    }
    const blobs = images.filter(page => typeof page !== "string");
    if (blobs.reduce((size, page) => size + page.size, 0) > maxComicFileSize) return fail("La publication dépasse 80 Mio.", 413);
    if (!ids.length) {
      const folder = project.publicationId ? folders.publication(project.publicationId) : folders.staging;
      for (const page of blobs) uploaded.push(await storeFile(ctx, page, folder));
    }
    const result = await ctx.runMutation(internal.comics.publishing.publish, {
      ownerId: user._id, name: user.name, projectId: project._id, revision, description,
      chapterTitle: chapterTitle ?? undefined,
      readingDirection: direction ?? undefined, firstPageAlone: alone === null ? undefined : alone === "1",
      baseVersion: form.has("baseVersion") ? Number(form.get("baseVersion")) : undefined,
      republish: form.get("republish") === "1", notify: form.get("notify") === "1",
      seriesId: typeof seriesId === "string" && seriesId ? seriesId : undefined,
      seriesTitle: seriesTitle ?? undefined,
      tags,
      pages: uploaded.slice(0, expected),
      cover: uploaded[expected],
      publishAt: form.has("publishAt") ? Number(form.get("publishAt")) : undefined,
      season: form.has("season") ? Number(form.get("season")) : undefined,
    });
    if (result.error) return fail(result.error, result.status);
    usedUpload = result.usedUpload ?? false;
    return json({ publicationId: result.publicationId, scheduledAt: result.scheduledAt });
  } finally {
    if (!usedUpload) await discard(ctx, ...uploaded);
  }
});
