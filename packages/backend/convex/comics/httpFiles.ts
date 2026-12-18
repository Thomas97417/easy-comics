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
import type { Id } from "../_generated/dataModel";
import { httpAction } from "../_generated/server";
import type { ActionCtx } from "../_generated/server";
import { authComponent } from "../auth";
import { SITE_URL } from "../env";
import { rateLimitNotice } from "../../rate-limit";
import { invalidSeriesTags, validSeriesTags } from "../../series-tags";
import { rateLimiter, type FileOperation } from "../rateLimits";

export function headers() {
  return {
    "Access-Control-Allow-Origin": new URL(SITE_URL).origin,
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    Vary: "Origin",
  };
}

export function json(body: object, status = 200) {
  return Response.json(body, { status, headers: headers() });
}

export function fail(error: string, status: number) {
  return json({ error }, status);
}

export async function limitFileRequest(ctx: ActionCtx, name: FileOperation, userId: string) {
  const status = await rateLimiter.limit(ctx, name, { key: userId });
  if (status.ok) return;
  const { seconds, message } = rateLimitNotice(status.retryAfter);
  const response = fail(message, 429);
  response.headers.set("Retry-After", String(seconds));
  response.headers.set("Access-Control-Expose-Headers", "Retry-After");
  return response;
}

function revisionParam(url: URL, minimum: number) {
  const raw = url.searchParams.get("revision") ?? "";
  const revision = Number(raw);
  return /^\d+$/.test(raw) && Number.isSafeInteger(revision) && revision >= minimum ? revision : null;
}

function hasOversizedBody(request: Request) {
  return Number(request.headers.get("content-length")) > maxComicFileSize;
}

async function removeUploads(ctx: ActionCtx, files: Id<"_storage">[]) {
  await Promise.allSettled(files.map((file) => ctx.storage.delete(file)));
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
  const file = await ctx.storage.get(source);
  if (!file) return fail("La version enregistrée n’est plus disponible. Réessayez.", 409);
  return new Response(file, { headers: { ...headers(), "Content-Type": comicFileType } });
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
  if (request.headers.get("content-type") !== comicFileType) return fail("Format de projet invalide.", 400);

  const limited = await limitFileRequest(ctx, "saveDraft", user._id);
  if (limited) return limited;
  const file = await request.blob();
  if (file.size > maxComicFileSize) return fail("Le projet dépasse 80 Mio.", 413);
  const archive = await inspectComicFile(file).catch(() => null);
  if (!archive) return fail("Le projet est illisible ou contient trop de pages.", 400);
  const { comic } = archive.manifest;
  const title = comic.title.trim();
  if (!title || title.length > maxComicTitleLength) return fail("Donnez au projet un titre de 1 à 120 caractères.", 400);

  const original = await ctx.storage.store(file);
  let usedUpload = false;
  try {
    const result = await ctx.runMutation(internal.comicProjects.store, {
      ownerId: user._id, draftKey, revision, title, pageCount: comic.pages.length, original,
      slices: archive.slices, targetSeries: comic.targetSeries, backup: url.searchParams.get("backup") === "1",
    });
    if (!result) return fail("Une autre version de ce projet a été enregistrée. Enregistrez une copie pour conserver vos modifications.", 409);
    usedUpload = result.usedUpload;
    return json(result.project);
  } finally {
    if (!usedUpload) await removeUploads(ctx, [original]);
  }
});

async function isPublicationImage(page: FormDataEntryValue) {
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
  const seriesId = form.get("seriesId");
  const seriesTitle = form.get("seriesTitle");
  if (seriesTitle !== null && typeof seriesTitle !== "string") return fail("Le titre de la série est invalide.", 400);
  const tags = form.getAll("tag");
  if (!validSeriesTags(tags)) return fail(invalidSeriesTags, 400);
  const pages = form.getAll("page");
  const expected = project.slices?.length ?? project.pageCount;
  if (project.webtoon) {
    const cover = form.get("cover");
    if (!cover) return fail("Choisissez une couverture.", 400);
    pages.push(cover);
  }
  if (pages.length !== expected + Number(!!project.webtoon) || !(await Promise.all(pages.map(isPublicationImage))).every(Boolean)) {
    return fail("Chaque image doit être un JPEG de 5 Mio maximum.", 400);
  }
  const images = pages.filter((page): page is File => typeof page !== "string");
  if (images.reduce((size, page) => size + page.size, 0) > maxComicFileSize) return fail("La publication dépasse 80 Mio.", 413);

  const uploaded: Id<"_storage">[] = [];
  let usedUpload = false;
  try {
    for (const page of images) uploaded.push(await ctx.storage.store(page));
    const result = await ctx.runMutation(internal.comics.publishing.publish, {
      ownerId: user._id, name: user.name, projectId: project._id, revision, description,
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
    if (!usedUpload) await removeUploads(ctx, uploaded);
  }
});
