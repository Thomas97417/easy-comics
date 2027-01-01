import { Link, useNavigate } from "@tanstack/react-router";
import { BookOpen, ChevronDown, ChevronRight, FolderOpen, Layers3, PencilLine, Plus } from "lucide-react";
import { useId, useState } from "react";
import { Thumbnail } from "@/components/thumbnail";
import { Button } from "@/components/ui/button";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import type { OwnedSeries } from "@/lib/comic/cloud";
import { groupSummary, type CreationGroup } from "@/lib/comic/creations";
import { projectSearch } from "@/lib/comic/project-groups";
import { newChapterSearch, projectKey } from "@/lib/comic/studio-session";
import { cn } from "@/lib/utils";
import type { CollectionLayout } from "../layout-toggle";
import { CreationOptions } from "./creation-ui";
import { ProjectCard } from "./project-card";

type Props = {
  group: CreationGroup;
  onEdit: (series: OwnedSeries) => void;
  layout: CollectionLayout;
  defaultOpen: boolean;
};

function SeriesActions({ series, onEdit }: { series: OwnedSeries; onEdit: Props["onEdit"] }) {
  const navigate = useNavigate();
  return (
    <>
      <Button
        type="button" variant="outline" aria-label={`Nouveau chapitre pour « ${series.title} »`}
        onClick={() => void navigate({ to: "/atelier", search: newChapterSearch(series) })}
        className="h-9 rounded-lg border-input bg-transparent font-semibold hover:bg-card @max-[30rem]/projects:order-last @max-[30rem]/projects:ml-7 @max-[30rem]/projects:border-transparent @max-[30rem]/projects:text-primary pointer-coarse:h-11"
      >
        <Plus aria-hidden="true" strokeWidth={2.5} /> Nouveau chapitre
      </Button>
      <CreationOptions title={series.title}>
        <DropdownMenuItem onClick={() => onEdit(series)}><PencilLine /> Modifier la série</DropdownMenuItem>
        {series.publishedChapterCount > 0 && (
          <DropdownMenuItem render={<Link to="/series/$seriesId" params={{ seriesId: series._id }} />}>
            <BookOpen /> Voir la série en ligne
          </DropdownMenuItem>
        )}
      </CreationOptions>
    </>
  );
}

const batch = 12;

export function SeriesCard({ group, layout, onEdit, defaultOpen }: Props) {
  const { series, projects } = group;
  const title = series?.title ?? "Sans série";
  const [open, setOpen] = useState(defaultOpen);
  const [limit, setLimit] = useState(batch);
  const bodyId = useId();
  const Chevron = open ? ChevronDown : ChevronRight;

  return (
    <section className="min-w-0 rounded-xl border bg-card" aria-label={title}>
      <div className={cn(
        "flex flex-wrap items-center gap-1 rounded-xl px-2 py-2 @min-[39rem]/projects:py-3 @min-[39rem]/projects:pr-4 @min-[39rem]/projects:pl-2.5",
        open && "rounded-b-none border-b bg-muted/60",
      )}>
        <h2 className="min-w-0 flex-1 @max-[30rem]/projects:basis-[calc(100%-3rem)]">
          <button type="button" aria-expanded={open} aria-controls={bodyId} onClick={() => setOpen(!open)}
            className="flex w-full cursor-pointer items-center gap-2 rounded-lg p-1 text-left transition-colors hover:bg-foreground/5 @min-[39rem]/projects:gap-3 @min-[39rem]/projects:px-1.5">
            <Chevron aria-hidden="true" className="size-4 shrink-0" />
            {series ? (
              <Thumbnail src={series.cover} fallback={<Layers3 className="size-5" />}
                className="mr-1 h-[51px] w-10 rounded-md bg-muted text-muted-foreground shadow-[2px_2px_0_var(--card),3px_3px_0_var(--input)] ring-1 ring-border @min-[39rem]/projects:h-[57px] @min-[39rem]/projects:w-[46px] [&>img]:object-top" />
            ) : (
              <span className="grid h-[51px] w-[43px] shrink-0 place-items-center rounded-md border bg-card text-muted-foreground">
                <FolderOpen aria-hidden="true" className="size-[18px]" />
              </span>
            )}
            <span className="min-w-0">
              <span className="block text-base leading-tight font-bold tracking-tight wrap-anywhere @min-[39rem]/projects:text-[19px]">{title}</span>
              <span className="mt-1 block text-xs leading-normal font-medium text-pretty text-muted-foreground">{groupSummary(group)}</span>
            </span>
          </button>
        </h2>
        {series && !projects[0]?.folder && <SeriesActions series={series} onEdit={onEdit} />}
      </div>
      <div id={bodyId} hidden={!open}>
        {open && (projects.length ? (
          <ul className={layout === "grid"
            ? "grid grid-cols-2 gap-x-3 gap-y-6 p-3 @min-[39rem]/projects:grid-cols-3 @min-[39rem]/projects:gap-x-5 @min-[39rem]/projects:p-4 @min-[52rem]/projects:grid-cols-4"
            : "divide-y px-3 @min-[39rem]/projects:px-4"}>
            {projects.slice(0, limit).map(project => <ProjectCard key={projectKey(projectSearch(project))} project={project} layout={layout} />)}
          </ul>
        ) : <p className="p-5 text-center text-sm text-muted-foreground">Aucun chapitre pour le moment.</p>)}
        {open && projects.length > limit && (
          <Button variant="outline" className="mx-auto my-4 flex rounded-md" onClick={() => setLimit(limit + batch)}>
            Afficher la suite ({projects.length - limit})
          </Button>
        )}
      </div>
    </section>
  );
}
