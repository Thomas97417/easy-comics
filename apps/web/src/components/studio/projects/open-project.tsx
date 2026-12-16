import { Link, useLocation } from "@tanstack/react-router";
import { useConvexAuth } from "convex/react";
import { BookOpen, ChevronRight, Cloud, HardDrive, PanelsTopLeft, Search, Smartphone } from "lucide-react";
import { useEffect, useState } from "react";
import { ComicLoading, ComicLoadMore } from "@/components/comics/comic-layout";
import { ProjectCover } from "@/components/comics/creations/project-cover";
import { Button, buttonVariants } from "@/components/ui/button";
import { DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { useRouteList } from "@/hooks/use-route-list";
import type { SavedProject } from "@/lib/comic/cloud";
import { comicPages, comicSequences, formatComicDate } from "@/lib/comic/format";
import { projects } from "@/lib/comic/route-lists";
import { currentDraftKey, listLocalDrafts, type DraftSummary } from "@/lib/comic/storage";
import { cn } from "@/lib/utils";
import { findTab, type ProjectTab, type StudioSearch } from "./project-tab";

type Props = {
  tabs: ProjectTab[];
  active: ProjectTab;
  onOpen: (search: StudioSearch) => void;
};

function ProjectRow({ project, active, tabs, onOpen }: Props & { project: SavedProject | DraftSummary }) {
  const { pageCount, webtoon, updatedAt } = project;
  const search = "_id" in project ? { projet: project._id } : { brouillon: project.draftId };
  const tab = findTab(tabs, search);
  const title = tab?.info?.title ?? project.title;
  const Icon = webtoon ? Smartphone : PanelsTopLeft;
  return (
    <button
      type="button" onClick={() => onOpen(search)}
      className="group flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-left hover:bg-muted focus-visible:-outline-offset-2"
    >
      {"_id" in project && project.hasThumbnail ? (
        <ProjectCover project={project} portrait className="w-9 shrink-0 rounded-sm" />
      ) : (
        <span className="grid aspect-[5/7] w-9 shrink-0 place-items-center rounded border bg-muted text-muted-foreground">
          <Icon className="size-4" aria-hidden="true" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[13px] font-semibold">{title}</span>
        <span className="mt-0.5 block truncate text-muted-foreground">
          {webtoon ? comicSequences(pageCount) : comicPages(pageCount)}
          {updatedAt && ` · ${formatComicDate(updatedAt, true)}`}
        </span>
      </span>
      {tab ? (
        <span className={cn("rounded-md px-2 py-1 text-[11px] font-medium", tab === active ? "bg-accent text-accent-foreground" : "bg-muted")}>
          {tab === active ? "Actif" : "Ouvert"}
        </span>
      ) : <ChevronRight className="size-4 text-muted-foreground group-hover:text-primary" aria-hidden="true" />}
    </button>
  );
}

export function OpenProject({ onSample, ...props }: Props & { onSample: () => void }) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const returnTo = useLocation({ select: (location) => location.href });
  const { results, status, loadMore } = useRouteList(projects, isAuthenticated ? {} : "skip");
  const [drafts, setDrafts] = useState<DraftSummary[] | null>();
  const [filter, setFilter] = useState("");
  useEffect(() => {
    void listLocalDrafts().then(setDrafts, () => setDrafts(null));
  }, []);
  const query = filter.toLowerCase().trim();
  const matches = ({ title }: { title: string }) => title.toLowerCase().includes(query);
  const saved = results.filter((project) => {
    const info = findTab(props.tabs, { projet: project._id })?.info;
    return matches(project) || (info && matches(info));
  });
  const local = drafts?.filter(matches);
  const heading = "mb-1.5 flex items-center gap-2 px-2.5 text-xs font-semibold text-muted-foreground";
  const hint = "px-2.5 py-3 text-xs text-muted-foreground";
  return (
    <DialogContent className="max-h-[calc(100svh-2rem)] grid-cols-1 grid-rows-[auto_auto_minmax(0,1fr)_auto] rounded-xl p-5 sm:max-w-lg">
      <DialogHeader>
        <DialogTitle className="text-base font-semibold">Ouvrir un projet</DialogTitle>
        <DialogDescription>Choisissez une création pour l’ouvrir dans un onglet de l’atelier.</DialogDescription>
      </DialogHeader>
      <div className="relative">
        <Search aria-hidden="true" className="absolute top-2.5 left-3 size-4 text-muted-foreground" />
        <Input
          type="search" aria-label="Rechercher un projet" placeholder="Rechercher par titre…"
          className="h-9 rounded-lg pl-9" value={filter} onChange={(event) => setFilter(event.target.value)}
        />
      </div>
      <div className="studio-scroll-area -mx-2.5 min-h-0 divide-y overflow-y-auto overscroll-contain">
        <section className="pb-3">
          <h3 className={heading}><Cloud className="size-4" /> Mes créations</h3>
          {isLoading || (isAuthenticated && status === "LoadingFirstPage") ? (
            <ComicLoading label="Chargement des projets…" />
          ) : !isAuthenticated ? (
            <div className="flex items-center justify-between gap-3 px-2.5 py-2">
              <p className="text-muted-foreground">Retrouvez les projets de votre compte.</p>
              <Link to="/sign-in" search={{ retour: returnTo }} className={cn(buttonVariants({ variant: "outline" }), "rounded-md")}>
                Se connecter
              </Link>
            </div>
          ) : (
            <>
              {saved.map((project) => <ProjectRow key={project._id} project={project} {...props} />)}
              {!saved.length && <p className={hint}>{query ? "Aucun résultat parmi les projets chargés." : "Aucun projet enregistré dans votre compte."}</p>}
              <ComicLoadMore status={status} onMore={loadMore} />
            </>
          )}
        </section>
        <section className="pt-4">
          <h3 className={heading}><HardDrive className="size-4" /> Brouillons sur cet appareil</h3>
          {drafts === undefined ? <ComicLoading label="Chargement des brouillons…" /> : drafts === null ? (
            <p className={hint} role="alert">Impossible de lire les brouillons dans ce navigateur.</p>
          ) : local?.length ? (
            local.map((project) => <ProjectRow key={project.draftId ?? currentDraftKey} project={project} {...props} />)
          ) : <p className={hint}>{query ? "Aucun brouillon correspondant." : "Aucun brouillon local."}</p>}
        </section>
      </div>
      <Button type="button" variant="outline" className="gap-2 rounded-lg" onClick={onSample}>
        <BookOpen /> Ouvrir un exemple
      </Button>
    </DialogContent>
  );
}
