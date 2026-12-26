import { Link, useLocation } from "@tanstack/react-router";
import { BookOpen, Cloud, FolderOpen, NotebookPen, Search } from "lucide-react";
import { useLayoutEffect, useRef, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";
import { LocalDraftManager } from "./local-draft-manager";
import { ImportProject } from "./import-project";
import { OpenProjectRow, OpenSeriesRow, type ProjectRow } from "./open-project-row";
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
  { id: "drafts", label: "Brouillons", icon: NotebookPen },
] as const;

export function OpenProject({ open, ownerId, ...props }: Props & { open: boolean; ownerId?: string }) {
  const lists = useProjectLists(ownerId);
  return open && lists ? <ProjectPicker {...props} {...lists} /> : null;
}

function ProjectPicker({ groups, isAuthenticated, localUnavailable, tabs, active, onOpen, onSample }: Props & ProjectLists) {
  const returnTo = useLocation({ select: (location) => location.href });
  const [source, setSource] = useState<typeof sources[number]["id"]>("all");
  const [manage, setManage] = useState(false);
  const [filter, setFilter] = useState("");
  const query = filter.toLowerCase().trim();
  const list = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (list.current) list.current.scrollTop = 0;
  }, [source, query]);
  if (manage) return <LocalDraftManager tabs={tabs} onBack={() => setManage(false)} />;
  const visible = groups.map(({ key, series, items }) => {
    const matchesSeries = series?.title.toLowerCase().includes(query);
    const rows: ProjectRow[] = [];
    for (const item of items) {
      if (source === "account" && !item.search.projet) continue;
      if (source === "drafts" && !item.draft) continue;
      const tab = findTab(tabs, item.search);
      const title = tab?.info?.title ?? item.project.title;
      const number = item.chapter === undefined ? "" : `chapitre ${item.chapter} ch. ${item.chapter}`;
      if (query && !matchesSeries && ![title, item.project.title, number].some((text) => text.toLowerCase().includes(query))) continue;
      rows.push({ ...item, title, state: tab === active ? "Actif" : tab ? "Ouvert" : undefined });
    }
    return { key, series, rows };
  }).filter(({ rows }) => rows.length);
  const count = visible.reduce((total, { rows }) => total + rows.length, 0);
  const unavailable = source !== "account" && localUnavailable;
  function emptyMessage() {
    if (!isAuthenticated && source === "account") return "Connectez-vous pour retrouver vos créations.";
    if (query) return "Aucun projet correspondant.";
    return source === "drafts" ? "Aucun brouillon." : "Aucun projet enregistré.";
  }

  return (
    <DialogContent className="h-[min(30rem,calc(100dvh-1.5rem))] max-w-[min(27rem,calc(100vw-1.5rem))] grid-cols-1 grid-rows-[auto_minmax(0,1fr)_auto] gap-0 overflow-hidden rounded-xl p-0 shadow-xl sm:max-w-[27rem] lg:h-[min(33.125rem,calc(100dvh-1.5rem))] lg:max-w-[31rem]">
      <DialogHeader className="gap-3 px-4 pt-3.5">
        <DialogTitle className="flex items-center gap-2 pr-7 text-[15px] leading-5 font-semibold">
          <FolderOpen aria-hidden="true" className="size-[18px] text-primary" /> Ouvrir un projet
        </DialogTitle>
        <DialogDescription className="sr-only">
          Dépliez une série pour ouvrir un chapitre ou un brouillon dans un onglet.
        </DialogDescription>
        <div className="relative">
          <Search aria-hidden="true" className="absolute top-2.5 left-2.5 size-3.5 text-muted-foreground" />
          <Input
            type="search" aria-label="Rechercher un projet" placeholder="Rechercher une série, un chapitre, un projet…"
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
        {source === "drafts" && !unavailable && (
          <Button type="button" size="sm" variant="outline" onClick={() => setManage(true)}>
            Gérer les brouillons de cet appareil
          </Button>
        )}
      </DialogHeader>
      <div ref={list} className="studio-scroll-area flex min-h-0 flex-col overflow-y-auto overscroll-contain px-2 py-1.5">
        {unavailable && <p role="alert" className="p-2 text-muted-foreground">Brouillons locaux indisponibles.</p>}
        {visible.map(({ key, series, rows }) => series ? (
          <OpenSeriesRow
            key={query ? `search:${key}` : key} title={series.title} items={rows} onOpen={onOpen} defaultOpen={!!query}
          />
        ) : (
          <OpenProjectRow key={key} item={rows[0]!} onOpen={onOpen} />
        ))}
        {!count && !unavailable && (
          <p role="status" className="grid flex-1 place-items-center px-4 text-center text-muted-foreground">
            {emptyMessage()}
          </p>
        )}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-1 border-t px-2 py-2">
        <ImportProject onOpen={onOpen} />
        <Button type="button" variant="ghost" size="sm" className="gap-1.5 rounded-md" onClick={onSample}>
          <BookOpen /> Ouvrir un exemple
        </Button>
        {!isAuthenticated ? (
          <Link to="/sign-in" search={{ retour: returnTo }} className={cn(buttonVariants({ variant: "ghost", size: "sm" }), "rounded-md text-primary")}>
            Se connecter
          </Link>
        ) : (
          <span className="pr-2 text-[11px] text-muted-foreground tabular-nums max-[440px]:sr-only" aria-live="polite">
            {count} {query ? "résultat" : "projet"}{count > 1 && "s"}
          </span>
        )}
      </div>
    </DialogContent>
  );
}
