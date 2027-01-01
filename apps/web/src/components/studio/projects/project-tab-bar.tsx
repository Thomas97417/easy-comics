import { DndContext, pointerWithin } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy } from "@dnd-kit/sortable";
import { useLayoutEffect, useRef } from "react";
import { TabsList } from "@/components/ui/tabs";
import type { MoveTarget } from "@/lib/comic/order";
import { useListSensors } from "../sortable-list";
import type { ActiveAgent } from "./project-navigation";
import type { ProjectTab, StudioSearch } from "./project-tab";
import { SortableProjectTab } from "./sortable-project-tab";

export type ProjectTabBarProps = {
  tabs: ProjectTab[];
  panels: ProjectTab[];
  active?: ProjectTab;
  agent?: ActiveAgent;
  onClose: (tab: ProjectTab) => void;
  onMove: (id: string, target: MoveTarget) => void;
  onOpen: (search: StudioSearch) => void;
};

export function ProjectTabBar({ tabs, panels, active, agent, onClose, onMove, onOpen }: ProjectTabBarProps) {
  const sensors = useListSensors();
  const focusSelected = useRef(false);
  const activeIndex = active ? tabs.indexOf(active) : -1;
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const selected = list.current?.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
    selected?.scrollIntoView?.({ inline: "nearest", block: "nearest" });
    if (focusSelected.current) {
      selected?.focus();
      focusSelected.current = false;
    }
  }, [active?.id, activeIndex, tabs.length]);

  const counts = new Map<string, number>();
  const titles = new Map<string, string>();
  for (const tab of panels) {
    const name = tab.info?.title ?? "Projet";
    const count = (counts.get(name) ?? 0) + 1;
    counts.set(name, count);
    titles.set(tab.id, count > 1 ? `${name} (${count})` : name);
  }

  return (
    <DndContext
      id="studio-project-tabs" sensors={sensors} collisionDetection={pointerWithin}
      accessibility={{
        screenReaderInstructions: { draggable: "Maj et flèche haut ou bas pour déplacer le projet." },
        announcements: {
          onDragStart: ({ active }) => `Déplacement de ${titles.get(String(active.id))}.`,
          onDragOver: ({ over }) => over
            ? `Position ${tabs.findIndex((tab) => tab.id === over.id) + 1} sur ${tabs.length}.`
            : "Hors des projets.",
          onDragEnd: ({ over }) => over ? "Projet déposé." : "Déplacement annulé.",
          onDragCancel: () => "Déplacement annulé.",
        },
      }}
      onDragEnd={({ active, over }) => {
        if (over && active.id !== over.id) onMove(String(active.id), String(over.id));
      }}
    >
      <SortableContext items={tabs} strategy={verticalListSortingStrategy} disabled={tabs.length < 2}>
        <TabsList ref={list} aria-label="Projets ouverts" activateOnFocus
          className="flex w-full min-w-0 flex-col items-stretch justify-start gap-1 bg-transparent p-0">
          {tabs.map((tab, index) => (
            <SortableProjectTab
              key={tab.id} tab={tab} title={titles.get(tab.id)!} index={index} current={tab === active}
              agent={tab === active ? agent : undefined} onOpen={onOpen}
              onClose={fromKeyboard => {
                focusSelected.current = fromKeyboard && tab.info?.saveStatus === "saved";
                onClose(tab);
              }}
              onStep={step => {
                if (!tabs[index + step]) return;
                focusSelected.current = true;
                onMove(tab.id, step);
              }}
            />
          ))}
        </TabsList>
      </SortableContext>
    </DndContext>
  );
}
