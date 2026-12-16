import { createContext, useContext, useLayoutEffect } from "react";
import type { ComicProject } from "@/hooks/use-comic-project";
import { currentDraftKey, draftStorageKey } from "@/lib/comic/storage";
import type { Route } from "@/routes/atelier";

export type StudioSearch = typeof Route.types.fullSearchSchema;
export type ProjectDialog = "open" | "new" | "sample";

export type ProjectInfo = {
  title: string;
  webtoon?: boolean;
  draftKey: string;
  storageKey: string;
  projectId?: string;
  saveStatus: ComicProject["saveStatus"];
  modified: boolean;
};

export type ProjectTab = {
  id: string;
  search: StudioSearch;
  info?: ProjectInfo;
};

export function projectKey({ projet, brouillon }: StudioSearch) {
  return projet ? `cloud:${projet}` : brouillon ? draftStorageKey(brouillon) : currentDraftKey;
}

export function findTab(tabs: ProjectTab[], search: StudioSearch) {
  const id = projectKey(search);
  return tabs.find((tab) => tab.id === id || tab.info?.storageKey === id ||
    (search.projet ? tab.info?.projectId === search.projet : search.brouillon && tab.info?.draftKey === search.brouillon));
}

type TabContext = {
  active: boolean;
  report: (info?: ProjectInfo) => void;
  openDialog: (dialog: ProjectDialog) => void;
};

export const ProjectTabContext = createContext<TabContext | null>(null);

export function useProjectTab(project: ComicProject, storageKey = currentDraftKey) {
  const tab = useContext(ProjectTabContext);
  const report = tab?.report;
  const { comic: { title, webtoon }, draftKey, cloud, isCloudCurrent, ready } = project;
  const saveStatus = project.savingToCloud ? "saving" : project.saveStatus;
  const projectId = cloud?.projectId;
  useLayoutEffect(() => {
    if (ready) report?.({ title, webtoon, draftKey, storageKey, projectId, saveStatus, modified: !!projectId && !isCloudCurrent });
  }, [report, ready, title, webtoon, draftKey, storageKey, projectId, isCloudCurrent, saveStatus]);
  useLayoutEffect(() => () => report?.(), [report]);
  return tab;
}
