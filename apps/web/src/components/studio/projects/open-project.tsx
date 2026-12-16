import { Link, useLocation } from "@tanstack/react-router";
import { BookOpen, ChevronDown, Cloud, FolderOpen, HardDrive, Search } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { currentDraftKey } from "@/lib/comic/storage";
import { cn } from "@/lib/utils";
import { OpenProjectRow } from "./open-project-row";
import { findTab, type ProjectTab, type StudioSearch } from "./project-tab";
import { useProjectLists, type ProjectLists } from "./use-project-lists";

type Props = {
  tabs: ProjectTab[];
  active: ProjectTab;
  onOpen: (search: StudioSearch) => void;
  onSample: () => void;
};

const sources = [
  { id: "all", label: "Tous", icon: null },
  { id: "account", label: "Mes créations", icon: Cloud },
  { id: "local", label: "Brouillons", icon: HardDrive },
] as const;

export function OpenProject({ open, ownerId, ...props }: Props & { open: boolean; ownerId?: string }) {
  const lists = useProjectLists(ownerId);
  return open && lists ? <ProjectPicker {...props} {...lists} /> : null;
}

function ProjectPicker({ account, drafts, tabs, active, onOpen, onSample }: Props & ProjectLists) {
  const returnTo = useLocation({ select: (location) => location.href });
  const [source, setSource] = useState<typeof sources[number]["id"]>("all");
  const [filter, setFilter] = useState("");
  const query = filter.toLowerCase().trim();
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = 0;
  }, [source, query]);
  const saved = source !== "local" ? account?.results ?? [] : [];
  const local = source !== "account" ? drafts ?? [] : [];
  const items = [...saved, ...local]
    .sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0))
    .map((project) => {
      const tab = findTab(tabs, "_id" in project ? { projet: project._id } : { brouillon: project.draftId });
      return { project, tab, title: tab?.info?.title ?? project.title };
    })
    .filter(({ title, project }) => title.toLowerCase().includes(query) || project.title.toLowerCase().includes(query));
  const more = source !== "local" && account && account.status !== "Exhausted";
  const unavailable = source !== "account" && drafts === null;
  const plural = items.length > 1 ? "s" : "";
  function emptyMessage() {
    if (!account && source === "account") return "Connectez-vous pour retrouver vos créations.";
    if (query) return more ? "Aucun résultat dans les projets chargés." : "Aucun projet correspondant.";
    return source === "local" ? "Aucun brouillon sur cet appareil." : "Aucun projet enregistré.";
  }

  return (
    <DialogContent className="h-[min(30rem,calc(100dvh-1.5rem))] max-w-[min(27rem,calc(100vw-1.5rem))] grid-cols-1 grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden rounded-xl p-0 shadow-xl sm:max-w-[27rem]">
      <DialogHeader className="gap-3 px-4 pt-3.5">
        <DialogTitle className="flex items-center gap-2 pr-7 text-[15px] leading-5 font-semibold">
          <FolderOpen aria-hidden="true" className="size-[18px] text-primary" /> Ouvrir un projet
        </DialogTitle>
        <DialogDescription className="sr-only">
          Recherchez un projet de votre compte ou un brouillon sur cet appareil pour l’ouvrir dans un onglet.
        </DialogDescription>
        <div className="relative">
          <Search aria-hidden="true" className="absolute top-2.5 left-2.5 size-3.5 text-muted-foreground" />
          <Input
            type="search" aria-label="Rechercher un projet" placeholder="Rechercher par titre…"
            className="h-[34px] rounded-lg pl-8" value={filter} onChange={(event) => setFilter(event.target.value)}
          />
        </div>
        <div role="group" aria-label="Filtrer les projets" className="-mx-4 -mt-1 flex gap-4 border-b px-4 sm:gap-5">
          {sources.map(({ id, label, icon: Icon }) => (
            <button
              key={id} type="button" aria-pressed={source === id} onClick={() => setSource(id)}
              className="-mb-px flex h-8 cursor-pointer items-center gap-1.5 border-b-2 border-transparent text-xs font-medium text-muted-foreground hover:text-foreground aria-pressed:border-primary aria-pressed:text-primary"
            >
              {Icon && <Icon aria-hidden="true" className="size-3.5 max-[360px]:hidden" />}
              {label}
            </button>
          ))}
        </div>
      </DialogHeader>
      <div ref={list} className="studio-scroll-area flex min-h-0 flex-col overflow-y-auto overscroll-contain px-2 py-1.5">
        {unavailable && <p role="alert" className="p-2 text-muted-foreground">Brouillons locaux indisponibles.</p>}
        {items.map(({ project, tab, title }) => (
          <OpenProjectRow
            key={"_id" in project ? project._id : project.draftId ?? currentDraftKey}
            project={project} title={title} onOpen={onOpen} state={tab === active ? "Actif" : tab ? "Ouvert" : undefined}
          />
        ))}
        {!items.length && !unavailable && (
          <p role="status" className="grid flex-1 place-items-center px-4 text-center text-muted-foreground">
            {emptyMessage()}
          </p>
        )}
        {account && more && (
          <Button type="button" variant="ghost" className="my-1 self-center rounded-md text-primary" disabled={account.status === "LoadingMore"} onClick={account.loadMore}>
            {account.status === "LoadingMore" ? "Chargement…" : "Afficher la suite"} <ChevronDown />
          </Button>
        )}
      </div>
      <div className="flex h-12 items-center justify-between gap-1 border-t px-2">
        <Button type="button" variant="ghost" size="sm" className="gap-1.5 rounded-md" onClick={onSample}>
          <BookOpen /> Ouvrir un exemple
        </Button>
        {!account ? (
          <Link to="/sign-in" search={{ retour: returnTo }} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "rounded-md text-primary")}>
            Se connecter
          </Link>
        ) : (
          <span className="pr-2 text-[11px] text-muted-foreground tabular-nums" aria-live="polite">
            {items.length} {query ? "résultat" : "projet"}{plural}{!query && more && ` chargé${plural}`}
          </span>
        )}
      </div>
    </DialogContent>
  );
}
