import type { OwnedSeries, SavedProject } from "./cloud";
import { comicChapters } from "./format";
import { mergeProjects, projectSeriesId, type Project } from "./project-groups";
import { matchesReadingFormat, type FormatFilter } from "./series-sort";
import type { DraftSummary } from "./storage";

export type CreationFilters = {
  folder?: SavedProject["folder"];
  format?: FormatFilter;
  visibility?: "public" | "private" | "scheduled";
  source?: "device" | "account";
};

export type CreationGroup = {
  series?: OwnedSeries;
  projects: Project[];
};

export function creations(saved: SavedProject[], local: DraftSummary[] | null | undefined) {
  return mergeProjects(saved, local?.filter(item => !item.defaultExample) ?? []);
}

export function isOnline(project: Project) {
  return "_id" in project && !!project.publicationId && !project.publicationIsPrivate;
}

function chapterOrder(project: Project) {
  return ("_id" in project && project.chapter) || Number.MAX_SAFE_INTEGER;
}

export function creationGroups(projects: Project[], series: OwnedSeries[], filters: CreationFilters = {}) {
  const groups = new Map<string, CreationGroup>();
  const standalone: CreationGroup = { projects: [] };
  for (const item of series) {
    if (matchesReadingFormat(item, filters.format)) groups.set(item._id, { series: item, projects: [] });
  }
  for (const project of projects) {
    if (filters.folder !== project.folder || !matchesReadingFormat(project, filters.format)) continue;
    if (filters.source && filters.source !== ("_id" in project ? "account" : "device")) continue;
    const online = isOnline(project);
    if (filters.visibility === "public" && !online) continue;
    if (filters.visibility === "private" && online) continue;
    if (filters.visibility === "scheduled" && !("_id" in project && project.scheduledAt)) continue;

    const id = projectSeriesId(project);
    const group = id && groups.get(id);
    if (group && !!group.series?.webtoon === !!project.webtoon) group.projects.push(project);
    else standalone.projects.push(project);
  }

  // Les projets arrivent du plus récent au plus ancien. Classer les séries avant
  // de réordonner les chapitres pour conserver la date de la dernière activité.
  const result = [...groups.values()].filter(group =>
    (!filters.folder && !filters.visibility && !filters.source) || group.projects.length > 0);
  result.sort((a, b) => (b.projects[0]?.updatedAt ?? 0) - (a.projects[0]?.updatedAt ?? 0));
  for (const group of result) {
    group.projects.sort((a, b) => chapterOrder(b) - chapterOrder(a));
  }
  if (standalone.projects.length) result.push(standalone);
  return result;
}

export function releaseDate(at: number) {
  const date = new Date(at);
  const day = date.toLocaleDateString("fr-FR", { day: "numeric", month: "short" });
  return `${day} à ${date.toLocaleTimeString("fr-FR", { timeStyle: "short" })}`;
}

export function groupSummary({ series, projects }: CreationGroup) {
  if (!series) return `${projects.length} projet${projects.length > 1 ? "s" : ""}`;
  let online = 0, offline = 0, drafts = 0;
  let next = Infinity;
  for (const project of projects) {
    if (!("_id" in project)) drafts++;
    else if (project.scheduledAt) next = Math.min(next, project.scheduledAt);
    else if (!project.publicationId) drafts++;
    else if (project.publicationIsPrivate) offline++;
    else online++;
  }
  return [
    series.webtoon ? "Webtoon" : "BD",
    !projects.length && "Aucun chapitre",
    online && `${comicChapters(online)} en ligne`,
    drafts && `${drafts} brouillon${drafts > 1 ? "s" : ""}`,
    offline && `${offline} hors ligne`,
    next !== Infinity && `Sortie le ${releaseDate(next)}`,
  ].filter(Boolean).join(" · ");
}
