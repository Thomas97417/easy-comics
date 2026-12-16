import { useNavigate } from "@tanstack/react-router";
import { memo, useCallback, useState } from "react";
import { Dialog } from "@/components/ui/dialog";
import { Tabs, TabsContent } from "@/components/ui/tabs";
import { mainConversation } from "@/lib/comic/agent/notifications";
import { CloseProject } from "./close-project";
import { NewProject } from "./new-project";
import { OpenProject } from "./open-project";
import { ProjectEditor } from "./project-editor";
import {
  findTab, projectKey, ProjectTabContext,
  type ProjectDialog, type ProjectInfo, type ProjectTab, type StudioSearch,
} from "./project-tab";
import { ProjectTabBar } from "./project-tab-bar";

type PanelProps = {
  id: string;
  search: StudioSearch;
  active: boolean;
  conversation?: string;
  update: (id: string, info?: ProjectInfo) => void;
  openDialog: (dialog: ProjectDialog) => void;
};

const ProjectPanel = memo(function ProjectPanel({ id, search, active, conversation, update, openDialog }: PanelProps) {
  const report = useCallback((info?: ProjectInfo) => update(id, info), [id, update]);
  return (
    <TabsContent
      keepMounted
      value={id}
      className="col-start-1 row-span-3 row-start-1 grid min-h-0 min-w-0 grid-cols-1 grid-rows-subgrid text-base/normal [&[inert]]:hidden"
    >
      <ProjectTabContext value={{ active, report, openDialog }}>
        <ProjectEditor search={search} conversation={conversation === mainConversation ? null : conversation} />
      </ProjectTabContext>
    </TabsContent>
  );
});

export function ProjectTabs({ search }: { search: StudioSearch }) {
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<ProjectDialog>();
  const [closingId, setClosingId] = useState<string>();
  const [tabs, setTabs] = useState<ProjectTab[]>(() => [{ id: projectKey(search), search }]);
  const closing = tabs.find((tab) => tab.id === closingId);
  // Les liens directs et les notifications rejoignent les mêmes onglets que le sélecteur.
  const current = findTab(tabs, search);
  const active = current ?? { id: projectKey(search), search };
  if (!current) setTabs([...tabs, active]);

  const update = useCallback((id: string, info?: ProjectInfo) => {
    setTabs((previous) => previous.map((tab) => tab.id === id ? { ...tab, info } : tab));
  }, []);

  function open(target: StudioSearch) {
    setDialog(undefined);
    const opened = findTab(tabs, target);
    if (opened === active) return;
    return navigate({ to: "/atelier", search: opened?.search ?? target, replace: true, resetScroll: false });
  }

  async function close(tab: ProjectTab, confirmed = false) {
    if (tabs.length <= 1 || tab.info?.saveStatus === "saving") return;
    if (!confirmed && tab.info?.saveStatus === "failed") {
      setClosingId(tab.id);
      return;
    }
    setClosingId(undefined);
    if (tab === active) {
      const index = tabs.indexOf(tab);
      await open((tabs[index + 1] ?? tabs[index - 1]).search);
    }
    setTabs((previous) => previous.filter(({ id }) => id !== tab.id));
  }

  return (
    <Tabs
      value={active.id}
      onValueChange={(id) => {
        const tab = tabs.find((item) => item.id === id);
        if (tab) void open(tab.search);
      }}
      className="grid h-svh grid-cols-1 grid-rows-[52px_38px_minmax(0,1fr)] gap-0 overflow-hidden bg-background sm:grid-rows-[60px_38px_minmax(0,1fr)]"
    >
      <ProjectTabBar tabs={tabs} active={active} onOpen={open} onClose={close} openDialog={setDialog} />
      {tabs.map((tab) => (
        <ProjectPanel
          key={tab.id} id={tab.id} search={tab.search} active={tab === active}
          conversation={tab === active ? search.conversation : undefined}
          update={update} openDialog={setDialog}
        />
      ))}
      {closing?.info && (
        <CloseProject title={closing.info.title} onClose={() => void close(closing, true)} onCancel={() => setClosingId(undefined)} />
      )}
      {dialog && (
        <Dialog open onOpenChange={(visible) => { if (!visible) setDialog(undefined); }}>
          {dialog === "open" ? (
            <OpenProject tabs={tabs} active={active} onOpen={open} />
          ) : (
            <NewProject dialog={dialog} initialWebtoon={active.info?.webtoon} onOpen={open} />
          )}
        </Dialog>
      )}
    </Tabs>
  );
}
