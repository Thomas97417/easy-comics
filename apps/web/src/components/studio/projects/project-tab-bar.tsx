import { Check, ChevronsRight, FolderOpen, PanelsTopLeft, Plus, Smartphone, TriangleAlert, X } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { TabsList, TabsTrigger } from "@/components/ui/tabs";
import { cn } from "@/lib/utils";
import { IconButton, StudioMenu } from "../studio-controls";
import { useResizeMeasurement } from "../use-resize-measurement";
import type { ProjectDialog, ProjectTab, StudioSearch } from "./project-tab";

type Props = {
  tabs: ProjectTab[];
  active: ProjectTab;
  onClose: (tab: ProjectTab) => void;
  onOpen: (search: StudioSearch) => void;
  openDialog: (dialog: ProjectDialog) => void;
};

export function ProjectTabBar({ tabs, active, onClose, onOpen, openDialog }: Props) {
  const selected = useRef<HTMLDivElement>(null);
  const focusAfterClose = useRef(false);
  const [list, overflow] = useResizeMeasurement((el) => el.scrollWidth > el.clientWidth, false);
  useLayoutEffect(() => {
    selected.current?.scrollIntoView?.({ inline: "nearest", block: "nearest" });
    if (focusAfterClose.current) {
      selected.current?.querySelector<HTMLElement>("[role=tab]")?.focus();
      focusAfterClose.current = false;
    }
  }, [active.id, active.info?.title, tabs.length, overflow]);

  const closable = tabs.length > 1;
  const counts = new Map<string, number>();
  const entries = tabs.map((tab) => {
    const name = tab.info?.title ?? "Projet";
    const count = (counts.get(name) ?? 0) + 1;
    counts.set(name, count);
    return { tab, title: count > 1 ? `${name} (${count})` : name };
  });

  return (
    <div className="relative z-10 col-start-1 row-start-2 flex min-w-0 items-center border-b bg-muted">
      <Button
        type="button" variant="ghost" aria-label="Ouvrir un projet" title="Ouvrir un projet"
        onClick={() => openDialog("open")}
        className="h-full gap-2 border-r-border px-3 font-semibold hover:bg-background sm:px-4"
      >
        <FolderOpen aria-hidden="true" className="size-4" /> Ouvrir
      </Button>
      <TabsList
        ref={list} aria-label="Projets ouverts" activateOnFocus
        className="h-full min-w-0 justify-start overflow-x-auto overscroll-x-contain p-0 [scrollbar-width:none] group-data-horizontal/tabs:h-full"
      >
        {entries.map(({ tab, title }) => {
          const { info } = tab;
          const Icon = info?.webtoon ? Smartphone : PanelsTopLeft;
          const current = tab === active;
          return (
            <div
              key={tab.id} ref={current ? selected : undefined}
              className={cn(
                "relative flex h-full shrink-0 items-center border-r",
                current ? "bg-background before:absolute before:inset-x-0 before:top-0 before:h-0.5 before:bg-brand" : "hover:bg-background/60",
              )}
            >
              <TabsTrigger
                value={tab.id} title={title}
                className={cn(
                  "h-full max-w-[min(12rem,46vw)] flex-none justify-start gap-2 border-0 bg-transparent px-3 text-muted-foreground focus-visible:-outline-offset-2 sm:max-w-60 sm:px-4",
                  "data-active:bg-transparent data-active:font-semibold dark:data-active:bg-transparent",
                  closable && "pr-9 sm:pr-9",
                )}
                onKeyDown={(event) => {
                  if (!closable || event.key !== "Delete" || event.repeat) return;
                  event.preventDefault();
                  focusAfterClose.current = info?.saveStatus === "saved";
                  onClose(tab);
                }}
              >
                <Icon aria-hidden="true" className={cn("size-3.5", current && "text-primary")} />
                <span className="truncate">{title}</span>
                {info?.saveStatus === "failed" ? (
                  <TriangleAlert className="size-3.5 text-destructive" aria-label="Sauvegarde indisponible" />
                ) : info?.modified && (
                  <span className="size-1.5 shrink-0 rounded-full bg-primary" title="Modifications locales" />
                )}
              </TabsTrigger>
              {closable && (
                <IconButton
                  label={`Fermer ${title}`} tabIndex={-1}
                  className="absolute right-1 size-7 hover:bg-foreground/10 hover:text-foreground"
                  disabled={info?.saveStatus === "saving"} onClick={() => onClose(tab)}
                >
                  <X className="size-3.5" />
                </IconButton>
              )}
            </div>
          );
        })}
      </TabsList>
      {overflow && (
        <DropdownMenu>
          <DropdownMenuTrigger render={<IconButton label="Tous les onglets" className="ml-1 hover:bg-background" />}>
            <ChevronsRight />
          </DropdownMenuTrigger>
          <StudioMenu align="end" className="studio-scroll-area max-h-[60svh] max-w-[80vw] overflow-y-auto">
            {entries.map(({ tab, title }) => (
              <DropdownMenuItem key={tab.id} onClick={() => onOpen(tab.search)}>
                <span className="max-w-60 flex-1 truncate">{title}</span>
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
