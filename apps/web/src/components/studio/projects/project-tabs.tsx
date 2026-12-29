import { useNavigate } from "@tanstack/react-router";
import { memo, useCallback, useLayoutEffect, useMemo, useState } from "react";
import { LayerClipboardProvider } from "@/components/studio/layer-clipboard";
import { Dialog } from "@/components/ui/dialog";
import { Tabs } from "@base-ui/react/tabs";
import { TabsContent } from "@/components/ui/tabs";
import { useEventCallback } from "@/hooks/use-event-callback";
import { mainConversation } from "@/lib/comic/agent/notifications";
import { moveById } from "@/lib/comic/order";
import { projectKey, readStudioSession, serializeStudioSession, studioSessionKey } from "@/lib/comic/studio-session";
import { writeLocalValue } from "@/lib/local-storage";
import { CloseProject } from "./close-project";
import { NewProject } from "./new-project";
import { OpenProject } from "./open-project";
import { OpenScenes, openScenes } from "./open-scenes";
import { ProjectEditor } from "./project-editor";
import {
  findTab, ProjectTabContext,
  type Correction, type OpenProjectTab, type ProjectDialog, type ProjectInfo, type ProjectTab, type ScriptDestination,
  type ScriptRequest, type StudioSearch,
} from "./project-tab";
import { SidebarProvider } from "@/components/ui/sidebar";
import { ProjectGroups, ProjectNavigation, type ActiveAgent, type ProjectTools } from "./project-navigation";
import { ProjectSidebar } from "./project-sidebar";
import { useProjectLists } from "./use-project-lists";

type PanelProps = {
  correction?: Correction;
  setCorrection: (correction?: Correction) => void;
  id: string;
  ownerId?: string;
  search: StudioSearch;
  active: boolean;
  conversation?: string;
  update: (id: string, info?: ProjectInfo) => void;
  openProject: OpenProjectTab;
  script?: ScriptRequest;
};

const ProjectPanel = memo(function ProjectPanel({ id, ownerId, search, active, conversation, update, openProject, script, correction, setCorrection }: PanelProps) {
  // Un onglet restauré attend sa première activation avant de charger ses planches.
  const [visited, setVisited] = useState(active);
  if (active && !visited) setVisited(true);
  const report = useCallback((info?: ProjectInfo) => update(id, info), [id, update]);
  return (
    <TabsContent
      keepMounted
      value={id}
      className="@container/studio grid h-full min-h-0 min-w-0 grid-cols-1 grid-rows-[auto_minmax(0,1fr)] overflow-hidden bg-background text-base/normal [&[inert]]:hidden [&[hidden]]:hidden"
    >
      <ProjectTabContext value={{ active, ownerId, report, openProject, script, correction, setCorrection }}>
        {visited && <ProjectEditor search={search} conversation={conversation === mainConversation ? null : conversation} />}
      </ProjectTabContext>
    </TabsContent>
  );
});

export function ProjectTabs({ search, ownerId }: { search: StudioSearch; ownerId?: string }) {
  const navigate = useNavigate();
  const [scenes] = useState(openScenes);
  const [account, setAccount] = useState<HTMLDivElement | null>(null);
  const [agent, register] = useState<ActiveAgent>();
  const [tools, setTools] = useState<ProjectTools | null>(null);
  const [correction, setCorrection] = useState<Correction>();
  const [dialog, setDialog] = useState<ProjectDialog>();
  const lists = useProjectLists(ownerId, dialog === "open");
  const [script, setScript] = useState<ScriptRequest & { id: string }>();
  const [closingId, setClosingId] = useState<string>();
  const key = studioSessionKey(ownerId);
  const [initial] = useState(() => readStudioSession(key));
  const [tabs, setTabs] = useState<ProjectTab[]>(initial.tabs);
  const [resume, setResume] = useState(() => {
    if (Object.values(search).some((value) => value !== undefined)) return;
    const previous = initial.active?.search;
    if (previous?.projet || previous?.brouillon) return previous;
  });
  if (resume && (search.projet || search.brouillon)) setResume(undefined);
  useLayoutEffect(() => {
    if (resume) void navigate({ to: "/atelier", search: resume, replace: true, resetScroll: false });
  }, [navigate, resume]);

  const target = resume ?? search;
  const closing = tabs.find((tab) => tab.id === closingId);
  // Déplacer les onglets laisse les éditeurs en place et les titres homonymes numérotés par ordre d’ouverture.
  const panels = useMemo(() => [...tabs].sort((a, b) => a.openingIndex - b.openingIndex), [tabs]);
  // Les liens directs et les notifications rejoignent les mêmes onglets que le sélecteur.
  const current = findTab(tabs, target);
  const active = current ?? { id: projectKey(target), search: target, openingIndex: (panels.at(-1)?.openingIndex ?? -1) + 1 };
  if (!current) setTabs([...tabs, active]);
  const navigation = useMemo(() => ({
    account, register, setTools, tools: tools?.id === active.id ? tools : null,
  }), [account, tools, active.id]);

  const serialized = useMemo(() => serializeStudioSession(tabs, active.id), [tabs, active.id]);
  useLayoutEffect(() => {
    writeLocalValue(key, serialized);
  }, [key, serialized]);

  const update = useCallback((id: string, info?: ProjectInfo) => {
    setTabs((previous) => previous.map((tab) => tab.id === id ? { ...tab, info } : tab));
  }, []);

  const open = useEventCallback((target: StudioSearch, destination?: ScriptDestination) => {
    setDialog(undefined);
    const opened = findTab(tabs, target);
    setScript(destination ? { id: opened?.id ?? projectKey(target), ...destination, complete: () => setScript(undefined) } : undefined);
    if (opened === active && !target.conversation) return;
    const search = opened ? { ...opened.search, conversation: target.conversation } : target;
    return navigate({ to: "/atelier", search, replace: true, resetScroll: false });
  });

  async function close(tab: ProjectTab, confirmed = false) {
    if (tabs.length <= 1 || tab.info?.saveStatus === "saving") return;
    if (!confirmed && tab.info?.saveStatus === "failed") {
      setClosingId(tab.id);
      return;
    }
    setClosingId(undefined);
    if (tab === active) {
      const index = tabs.indexOf(tab);
      await open({ ...(tabs[index + 1] ?? tabs[index - 1]).search, conversation: undefined });
    }
    setTabs((previous) => previous.filter(({ id }) => id !== tab.id));
  }

  return (
    <SidebarProvider>
      <Tabs.Root orientation="vertical"
        data-studio=""
        value={active.id}
        onValueChange={(id) => {
          const tab = tabs.find((item) => item.id === id);
          if (tab) void open({ ...tab.search, conversation: undefined });
        }}
        className="flex h-dvh min-w-0 gap-0 overflow-hidden bg-background"
      >
        <ProjectNavigation value={navigation}>
          <ProjectSidebar lists={lists} account={setAccount} agent={agent}
            tabs={tabs} panels={panels} active={active} onOpen={open} onClose={close} openDialog={setDialog}
            onMove={(id, target) => setTabs((previous) => moveById(previous, id, target))}
          />
          <ProjectGroups value={lists?.groups}>
            <OpenScenes value={scenes}>
              <LayerClipboardProvider>
                {panels.map((tab) => (
                  <ProjectPanel
                    key={tab.id} id={tab.id} ownerId={ownerId}
                    correction={tab === active ? correction : undefined} setCorrection={setCorrection} search={tab.search} active={tab === active}
                    conversation={tab === active ? target.conversation : undefined}
                    script={tab === active && script?.id === tab.id ? script : undefined}
                    update={update} openProject={open}
                  />
                ))}
              </LayerClipboardProvider>
            </OpenScenes>
          </ProjectGroups>
        </ProjectNavigation>
        {closing?.info && (
          <CloseProject title={closing.info.title} onClose={() => void close(closing, true)} onCancel={() => setClosingId(undefined)} />
        )}
        <Dialog open={!!dialog} onOpenChange={(visible) => { if (!visible) setDialog(undefined); }}>
          {dialog === "open" && lists && (
            <OpenProject {...lists} tabs={tabs} active={active} onOpen={open} onSample={() => setDialog("sample")} />
          )}
          {dialog && dialog !== "open" && (
            <NewProject dialog={dialog} initialWebtoon={active.info?.webtoon} onOpen={open} />
          )}
        </Dialog>
      </Tabs.Root>
    </SidebarProvider>
  );
}
