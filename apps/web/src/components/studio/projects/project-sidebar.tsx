import { Link } from "@tanstack/react-router";
import { BookOpen, ChevronRight, FolderClosed, FolderPlus, LibraryBig, LogIn, Moon, Plus, Search, SlidersHorizontal, SquarePen, Sun, UserRound } from "lucide-react";
import { useState, type Ref } from "react";
import { BrandLink } from "@/components/brand-link";
import { useTheme } from "@/components/theme-provider";
import { Button } from "@/components/ui/button";
import { Sidebar, SidebarContent, SidebarTrigger, useSidebar } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import { IconButton } from "../studio-controls";
import { ProjectConversations } from "./project-conversations";
import { rowActionClass } from "./project-row-actions";
import { ProjectSidebarGroup } from "./project-sidebar-group";
import { findTab, type ProjectDialog, type StudioSearch } from "./project-tab";
import { ProjectTabBar, type ProjectTabBarProps } from "./project-tab-bar";
import type { ProjectLists } from "./use-project-lists";

type Props = ProjectTabBarProps & {
  account: Ref<HTMLDivElement>;
  lists?: ProjectLists;
  onNew: () => void;
  openDialog: (dialog: ProjectDialog) => void;
};

const action = "flex h-9 w-full items-center justify-start gap-2.5 rounded-lg px-2.5 text-sm font-normal text-foreground/85 hover:bg-foreground/[0.06] hover:text-foreground dark:hover:bg-foreground/[0.06]";

function RecentProject({ title, draftKey, search, onOpen }: {
  title: string;
  draftKey?: string;
  search: StudioSearch;
  onOpen: (search: StudioSearch) => void;
}) {
  const { setOpenMobile } = useSidebar();
  const [expanded, setExpanded] = useState(false);
  return (
    <div>
      <div className="flex items-center">
        <button type="button" title={title} className={cn(action, "min-w-0 flex-1")}
          onClick={() => { setOpenMobile(false); onOpen(search); }}>
          <FolderClosed className="size-4 shrink-0 text-muted-foreground" />
          <span className="truncate">{title}</span>
        </button>
        {draftKey && <IconButton label={"Conversations · " + title} aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
          <ChevronRight className={cn("size-3.5", expanded && "rotate-90")} />
        </IconButton>}
      </div>
      {expanded && <ProjectConversations showEmpty search={search} draftKey={draftKey} onOpen={onOpen} onChoose={() => setOpenMobile(false)} />}
    </div>
  );
}

export function ProjectSidebar({ account, lists, onNew, openDialog, ...projects }: Props) {
  const { setOpenMobile, isMobile } = useSidebar();
  const { resolvedTheme, setTheme } = useTheme();
  const dark = resolvedTheme === "dark";
  const recent = lists?.groups.flatMap(({ items, series }) => items.flatMap(({ project, chapter, search }) => {
    if (findTab(projects.tabs, search)) return [];
    const title = series ? series.title + " · " + (chapter ? "Ch. " + chapter : project.title) : project.title;
    return [{ title, search, draftKey: project.draftKey, updatedAt: project.updatedAt ?? 0 }];
  })).sort((a, b) => b.updatedAt - a.updatedAt).slice(0, 6);
  function show(dialog: ProjectDialog) {
    setOpenMobile(false);
    openDialog(dialog);
  }
  function create() {
    setOpenMobile(false);
    onNew();
  }
  return (
    <Sidebar aria-label="Navigation de l’atelier">
      <div className="flex h-12 shrink-0 items-center justify-between pr-3 pl-5 [&_.brand-name]:block">
        <BrandLink compact />
        <div className="flex items-center gap-1">
          <IconButton label={projects.active ? "Ouvrir un projet" : "Rechercher un projet"} title="Rechercher un projet"
            onClick={() => show("open")}><Search /></IconButton>
          {isMobile && <SidebarTrigger />}
        </div>
      </div>
      <div className="space-y-0.5 px-2.5 pt-2">
        {projects.active && <Button variant="ghost" className={action} disabled={!projects.agent}
          onClick={() => { projects.agent?.start(); setOpenMobile(false); }}>
          <SquarePen /> Nouvelle conversation
        </Button>}
        <Button variant="ghost" className={cn(action, "aria-current:bg-foreground/[0.08] aria-current:text-foreground")}
          aria-current={projects.active ? undefined : "page"} onClick={create}>
          <FolderPlus /> Nouveau projet
        </Button>
        <Button variant="ghost" className={action} onClick={() => show("sample")}><BookOpen /> Exemples</Button>
      </div>
      <SidebarContent className="studio-scroll-area px-2.5 pb-4 [scrollbar-gutter:auto]">
        {!!projects.tabs.length && <ProjectSidebarGroup title="Projets" actions={<>
          <IconButton label="Voir tous les projets" className={rowActionClass} onClick={() => show("open")}>
            <SlidersHorizontal className="size-3.5" />
          </IconButton>
          <IconButton label="Créer un nouveau projet" className={rowActionClass} onClick={create}>
            <Plus className="size-[17px]" />
          </IconButton>
        </>}>
          <ProjectTabBar {...projects} />
        </ProjectSidebarGroup>}
        {!!recent?.length && (
          <ProjectSidebarGroup title="Récents">
            {recent.map(({ title, search, draftKey }) => (
              <RecentProject key={search.projet ?? search.brouillon ?? "local"} title={title}
                search={search} draftKey={lists?.isAuthenticated ? draftKey : undefined} onOpen={projects.onOpen} />
            ))}
          </ProjectSidebarGroup>
        )}
      </SidebarContent>
      <div className="flex items-center gap-1 px-2.5 py-2">
        <Link to="/mes-creations" className={cn(action, "flex-1")}><LibraryBig className="size-4" /> Mes créations</Link>
        <IconButton label={dark ? "Thème clair" : "Thème sombre"} onClick={() => setTheme(dark ? "light" : "dark")}>
          {dark ? <Sun /> : <Moon />}
        </IconButton>
      </div>
      <div ref={account} />
      {!projects.active && lists && <div className="border-t p-2.5">
        {lists.isAuthenticated ? <Link to="/settings" search={{}} className={action}><UserRound className="size-4" /> Mon compte</Link>
          : <Link to="/sign-in" search={{ retour: "/atelier?nouveau=true" }} className={action}>
            <LogIn className="size-4" /> Se connecter à Trame
          </Link>}
      </div>}
    </Sidebar>
  );
}
