import type { SavedProject } from "./cloud";
import type { DraftSummary } from "./storage";
import { projectKey, type StudioSearch } from "./studio-session";

type Project = SavedProject | DraftSummary;
type Series = { _id: string; title: string };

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
  const onAccount = new Set(saved.map((item) => item.draftKey));
  const projects: Project[] = [...saved.filter(item => !item.folder), ...local.filter((item) => !item.draftKey || !onAccount.has(item.draftKey))];

  // La première occurrence place la série à la date de son projet le plus récent.
  projects.sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
  for (const project of projects) {
    const cloud = "_id" in project;
    const draft = !cloud || (!project.publicationId && !project.scheduledAt && !!project.targetSeries);
    const seriesId = projectSeriesId(project);
    const collection = seriesId ? titles.get(seriesId) : undefined;
    const search: StudioSearch = cloud ? { projet: project._id } : { brouillon: project.draftId };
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
