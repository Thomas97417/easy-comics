import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { maxComicPages } from "@my-better-t-app/backend/comic-file";
import { request, type SavedProject } from "./cloud";
import { loadImage } from "./images";
import { fillFrame, newPage, newPanel, type Comic } from "./model";
import { decodeComicFile } from "./project-file";
import { localProject } from "./local-project";

export type ChapterVersion = FunctionReturnType<typeof api.comics.versions.history>["page"][number];

export function unpublished(project: SavedProject) {
  return !!project.publicationId && project.revision !== project.publishedRevision;
}

export function publicationStatus(project: SavedProject, dirty = false) {
  if (project.scheduledAt) {
    const date = new Date(project.scheduledAt).toLocaleString("fr-FR", { dateStyle: "short", timeStyle: "short" });
    return `Programmé le ${date}${dirty || project.revision !== project.scheduledRevision ? " · Brouillon modifié" : ""}`;
  }
  if (!project.publicationId) return "Brouillon";
  const state = project.publicationIsPrivate ? "Hors ligne" : "En ligne";
  const version = `${state} · v${project.publicationVersion ?? 1}`;
  if (!dirty && project.publishedRevision === undefined) return version + " · Brouillon à vérifier";
  return dirty || unpublished(project) ? version + " · Modifications non publiées" : version;
}

export function publicationAction(project?: SavedProject | null, dirty = false) {
  if (project?.scheduledAt) return "Programmation";
  if (!project?.publicationId) return "Publier";
  if (project.publicationIsPrivate) return "Remettre en ligne";
  return dirty || unpublished(project) ? "Publier les modifications" : "Publication";
}

export async function versionSource(project: SavedProject, version: ChapterVersion, signal?: AbortSignal) {
  const title = version.draftTitle ?? version.title;
  if (version.sourceRevision === project.revision) {
    const { draft } = await localProject(project, "saved", signal);
    if (draft) return { ...draft.comic, title };
  }
  const response = await request("/comics/draft", { projectId: project._id, versionId: version.id }, { signal });
  return { ...await decodeComicFile(await response.blob()), title };
}

// Les anciens chapitres peuvent avoir perdu leurs calques avant le versionnement.
export async function recoverImages(project: SavedProject, title: string, urls: (string | null)[]): Promise<Comic> {
  if (urls.length > maxComicPages) throw new Error("Ce rendu dépasse 100 images. Seule la lecture est disponible.");
  const pages = [];
  for (const url of urls) {
    if (!url) throw new Error("Une image du chapitre est indisponible.");
    const response = await fetch(url);
    if (!response.ok) throw new Error("Une image du chapitre est indisponible.");
    const source = await response.blob();
    const image = await loadImage(source);
    const bounds = { width: image.naturalWidth, height: image.naturalHeight };
    const page = newPage(`${project.webtoon ? "Séquence" : "Page"} ${pages.length + 1}`, bounds);
    page.layers = [{ ...fillFrame(newPanel(page, { ...bounds, x: 0, y: 0 }), source), border: 0 }];
    pages.push(page);
  }
  return { title, webtoon: project.webtoon, targetSeries: project.targetSeries, pages };
}
