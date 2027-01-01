import { Link } from "@tanstack/react-router";
import { ArrowLeft, FolderOpen, House } from "lucide-react";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { cn } from "@/lib/utils";
import type { OpenProjectTab, ProjectTab } from "./project-tab";
import { ProjectChoices, type StartPath } from "./start/project-choices";

type Props = {
  onOpen: OpenProjectTab;
  onBrowse: () => void;
  previous?: ProjectTab;
  initialWebtoon?: boolean;
};

const headerAction = "h-9 min-w-0 shrink rounded-lg px-2.5 text-[13px]";

export function NewProject({ onOpen, onBrowse, previous, initialWebtoon }: Props) {
  const [webtoon, setWebtoon] = useState(!!initialWebtoon);

  function choose(start: StartPath) {
    onOpen({
      brouillon: crypto.randomUUID(),
      webtoon: webtoon || undefined,
      exemple: start === "sample" ? "apex" : undefined,
    }, start === "story" ? { view: "scenario" } : undefined);
  }

  return (
    <div className="@container/studio grid h-full min-w-0 flex-1 grid-cols-1 grid-rows-[auto_minmax(0,1fr)]">
      <header className="flex h-12 items-center gap-1 border-b bg-background px-2">
        <SidebarTrigger className="size-8" />
        {previous ? (
          <Button type="button" variant="ghost" className={headerAction} onClick={() => onOpen(previous.search)}>
            <ArrowLeft /> <span className="truncate">Reprendre {previous.info?.title || "le projet"}</span>
          </Button>
        ) : (
          <Link to="/" className={cn(buttonVariants({ variant: "ghost" }), headerAction)}>
            <House /> Accueil
          </Link>
        )}
        <Button type="button" variant="ghost" aria-label="Ouvrir un projet"
          className="ml-auto h-9 rounded-lg px-2.5 text-[13px]" onClick={onBrowse}>
          <FolderOpen /> <span>Ouvrir<span className="hidden @min-[430px]/studio:inline"> un projet</span></span>
        </Button>
      </header>
      <main aria-label="Nouveau projet" className="studio-scroll-area flex min-h-0 flex-col overflow-y-auto overscroll-contain px-4 py-6 sm:px-7 sm:py-9">
        <div className="mx-auto my-auto grid w-full max-w-[54rem] shrink-0 grid-cols-1 gap-4 sm:gap-5">
          <ProjectChoices webtoon={webtoon} onFormat={setWebtoon} onChoose={choose} />
        </div>
      </main>
    </div>
  );
}
