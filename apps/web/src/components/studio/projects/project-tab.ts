import { createContext, useContext, useLayoutEffect } from "react";
import type { SavedProject } from "@/lib/comic/cloud";
import type { ComicProject } from "@/hooks/use-comic-project";
import { currentDraftKey } from "@/lib/comic/storage";
import type { StoryPlan } from "@/lib/comic/story/plan";
import { projectKey, type StoredTab, type StudioSearch } from "@/lib/comic/studio-session";
import { useReportScenes } from "./open-scenes";

export type { StudioSearch } from "@/lib/comic/studio-session";
export type ProjectDialog = "open" | "sample";

export type ProjectInfo = NonNullable<StoredTab["info"]> & { saveStatus?: ComicProject["saveStatus"] };
export type ProjectTab = StoredTab & { info?: ProjectInfo };

export function findTab(tabs: ProjectTab[], search: StudioSearch) {
  const id = projectKey(search);
  return tabs.find((tab) => tab.id === id || tab.info?.storageKey === id ||
    (search.projet ? tab.info?.projectId === search.projet : search.brouillon && tab.info?.draftKey === search.brouillon));
}

export type Correction = { source: SavedProject; targetId: string };

export type ScriptDestination = {
  view: "chapter" | "pages" | "scenario";
  idea?: { seriesId: string; chapter: number; id: string };
  chapter?: { seriesId?: string; number: number; draftKey?: string; addition?: StoryPlan };
};
export type ScriptRequest = ScriptDestination & { complete: () => void };
export type OpenProjectTab = (search: StudioSearch, script?: ScriptDestination) => void;

type TabContext = {
  correction?: Correction;
  setCorrection: (correction?: Correction) => void;
  active: boolean;
  ownerId?: string;
  report: (info?: ProjectInfo) => void;
  openProject: OpenProjectTab;
  script?: ScriptRequest;
};

export const ProjectTabContext = createContext<TabContext | null>(null);

export function useProjectTab(project: ComicProject, storageKey = currentDraftKey) {
  useReportScenes(project);
  const tab = useContext(ProjectTabContext);
  const report = tab?.report;
  const { comic: { title, webtoon }, draftKey, cloud, isCloudCurrent, ready } = project;
  const saveStatus = project.savingToCloud ? "saving" : project.saveStatus;
  const projectId = cloud?.projectId;
  useLayoutEffect(() => {
    if (ready) report?.({ title, webtoon, draftKey, storageKey, projectId, saveStatus, modified: !!projectId && !isCloudCurrent });
  }, [report, ready, title, webtoon, draftKey, storageKey, projectId, isCloudCurrent, saveStatus]);
  useLayoutEffect(() => {
    if (ready) return () => report?.();
  }, [report, ready]);
  return tab;
}
