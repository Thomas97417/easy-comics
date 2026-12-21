import { DndContext, pointerWithin } from "@dnd-kit/core";
import { horizontalListSortingStrategy, SortableContext } from "@dnd-kit/sortable";
import { Check, ChevronsRight, FolderOpen, Plus } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { TabsList } from "@/components/ui/tabs";
import { useResizeMeasurement } from "@/hooks/use-resize-measurement";
import type { MoveTarget } from "@/lib/comic/order";
import { useListSensors } from "../sortable-list";
import { IconButton, StudioMenu } from "../studio-controls";
import type { ProjectDialog, ProjectTab, StudioSearch } from "./project-tab";
import { SortableProjectTab } from "./sortable-project-tab";

type Props = {
  tabs: ProjectTab[];
  panels: ProjectTab[];
  active: ProjectTab;
  onClose: (tab: ProjectTab) => void;
  onMove: (id: string, target: MoveTarget) => void;
  onOpen: (search: StudioSearch) => void;
  openDialog: (dialog: ProjectDialog) => void;
};

export function ProjectTabBar({ tabs, panels, active, onClose, onMove, onOpen, openDialog }: Props) {
  const sensors = useListSensors();
  const focusSelected = useRef(false);
  const activeIndex = tabs.indexOf(active);
  const [list, overflow] = useResizeMeasurement((el) => el.scrollWidth > el.clientWidth, false);
  useLayoutEffect(() => {
    const selected = list.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    selected?.scrollIntoView?.({ inline: "nearest", block: "nearest" });
    if (focusSelected.current) {
      selected?.focus();
      focusSelected.current = false;
    }
  }, [active.id, activeIndex, active.info?.title, tabs.length, overflow, list]);

  const counts = new Map<string, number>();
  const titles = new Map<string, string>();
  for (const tab of panels) {
    const name = tab.info?.title ?? "Projet";
    const count = (counts.get(name) ?? 0) + 1;
    counts.set(name, count);
    titles.set(tab.id, count > 1 ? `${name} (${count})` : name);
  }

  return (
    <div className="relative z-10 col-start-1 row-start-2 flex min-w-0 items-center border-b bg-muted">
      <Button
        type="button" variant="ghost" aria-label="Ouvrir un projet" title="Ouvrir un projet"
        onClick={() => openDialog("open")}
        className="h-full gap-2 border-r-border px-3 font-semibold hover:bg-background sm:px-4"
      >
        <FolderOpen aria-hidden="true" className="size-4" /> Ouvrir
      </Button>
      <DndContext
        id="studio-project-tabs"
        sensors={sensors}
        collisionDetection={pointerWithin}
        autoScroll={{ canScroll: (element) => element === list.current }}
        accessibility={{
          screenReaderInstructions: { draggable: "Maj et flèche gauche ou droite pour déplacer l’onglet." },
          announcements: {
            onDragStart: ({ active }) => `Déplacement de ${titles.get(String(active.id))}.`,
            onDragOver: ({ over }) => over
              ? `Position ${tabs.findIndex((tab) => tab.id === over.id) + 1} sur ${tabs.length}.`
              : "Hors des onglets.",
            onDragEnd: ({ over }) => over ? "Onglet déposé." : "Déplacement annulé.",
            onDragCancel: () => "Déplacement annulé.",
          },
        }}
        onDragEnd={({ active, over }) => {
          if (over && active.id !== over.id) onMove(String(active.id), String(over.id));
        }}
      >
        <SortableContext items={tabs} strategy={horizontalListSortingStrategy} disabled={tabs.length < 2}>
          <TabsList
            ref={list} aria-label="Projets ouverts" activateOnFocus
            className="h-full min-w-0 justify-start overflow-x-auto overscroll-x-contain p-0 [scrollbar-width:none] group-data-horizontal/tabs:h-full"
          >
            {tabs.map((tab, index) => (
              <SortableProjectTab
                key={tab.id} tab={tab} title={titles.get(tab.id)!} current={tab === active}
                onClose={(fromKeyboard) => {
                  focusSelected.current = fromKeyboard && tab.info?.saveStatus === "saved";
                  onClose(tab);
                }}
                onStep={(step) => {
                  if (!tabs[index + step]) return;
                  focusSelected.current = true;
                  onMove(tab.id, step);
                }}
              />
            ))}
          </TabsList>
        </SortableContext>
      </DndContext>
      {overflow && (
        <DropdownMenu>
          <DropdownMenuTrigger render={<IconButton label="Tous les onglets" className="ml-1 hover:bg-background" />}>
            <ChevronsRight />
          </DropdownMenuTrigger>
          <StudioMenu align="end" className="studio-scroll-area max-h-[60svh] max-w-[80vw] overflow-y-auto">
            {tabs.map((tab) => (
              <DropdownMenuItem key={tab.id} onClick={() => onOpen(tab.search)}>
                <span className="max-w-60 flex-1 truncate">{titles.get(tab.id)}</span>
                {tab === active && <Check className="text-primary" />}
              </DropdownMenuItem>
            ))}
          </StudioMenu>
        </DropdownMenu>
      )}
      <IconButton label="Nouveau projet" className="mx-1 hover:bg-background" onClick={() => openDialog("new")}>
        <Plus />
      </IconButton>
    </div>
  );
}
