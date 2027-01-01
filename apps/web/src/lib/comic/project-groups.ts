import type { SavedProject } from "./cloud";
import type { DraftSummary } from "./storage";
import { projectKey, type StudioSearch } from "./studio-session";

export type Project = SavedProject | DraftSummary;
type Series = { _id: string; title: string };

export function projectSearch(project: Project): StudioSearch {
  if ("_id" in project) return { projet: project._id };
  // La clé de stockage peut différer de la clé de synchronisation des anciens brouillons.
  return project.draftId ? { brouillon: project.draftId } : { local: true };
}

export function mergeProjects(saved: SavedProject[], local: DraftSummary[]): Project[] {
  const onAccount = new Set(saved.map(item => item.draftKey));
  const independent = local.filter(item => !item.projectId && (!item.draftKey || !onAccount.has(item.draftKey)));
  return [...saved, ...independent].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
}

// Seul le compte confirme qu’un projet enregistré n’a pas déjà été publié ou programmé.
export function chapterDrafts(results: DraftSummary[], local: DraftSummary[] | null) {
  const copies = new Map(local?.filter(item => item.projectId).map(item => [item.projectId, item]));
  const saved = new Set(results.map(item => item.draftKey));
  return [
    ...results.map(item => copies.get(item.projectId) ?? item),
    ...(local ?? []).filter(item => !item.projectId && (!item.draftKey || !saved.has(item.draftKey))),
  ].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
}

export function draftSearch(item: DraftSummary, series: Series & { webtoon?: boolean }): StudioSearch {
  return item.projectId ? { projet: item.projectId } :
    { brouillon: item.draftId, serie: series._id, webtoon: series.webtoon };
}

export type PickerProject = {
  project: Project;
  search: StudioSearch;
  chapter?: number;
  draft: boolean;
};

export type ProjectGroup = {
  key: string;
  series?: Series;
  items: PickerProject[];
};

// Seuls les brouillons libres suivent la série cible du fichier importé.
export function projectSeriesId(project: Project) {
  return "_id" in project && (project.publicationId || project.scheduledAt)
    ? project.seriesId
    : project.targetSeries;
}

export function groupProjects(saved: SavedProject[], local: DraftSummary[], series: Series[]) {
  const titles = new Map(series.map((item) => [item._id, item]));
  const groups = new Map<string, ProjectGroup>();

  // La première occurrence place la série à la date de son projet le plus récent.
  for (const project of mergeProjects(saved, local)) {
    if (project.folder) continue;
    const cloud = "_id" in project;
    const draft = !cloud || (!project.publicationId && !project.scheduledAt && !!project.targetSeries);
    const seriesId = projectSeriesId(project);
    const collection = seriesId ? titles.get(seriesId) : undefined;
    const search = projectSearch(project);
    if (!cloud && collection) {
      search.serie = collection._id;
      search.webtoon = project.webtoon;
    }
    const key = collection ? `series:${collection._id}` : projectKey(search);
    const group: ProjectGroup = groups.get(key) ?? { key, series: collection, items: [] };
    group.items.push({ project, search, chapter: cloud ? project.chapter : undefined, draft });
    groups.set(key, group);
  }

  for (const group of groups.values()) {
    // Les chapitres programmés précèdent les brouillons, qui restent triés par date.
    group.items.sort((a, b) => Number(a.draft) - Number(b.draft) ||
      (a.chapter ?? Number.MAX_SAFE_INTEGER) - (b.chapter ?? Number.MAX_SAFE_INTEGER));
  }
  return [...groups.values()];
}
