import { Link } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvexAuth, usePaginatedQuery } from "convex/react";
import { LayoutGrid, List, PanelsTopLeft, Pencil } from "lucide-react";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ComicLoading, ComicLoadMore } from "../comic-layout";
import { EmptyCollection, publishButton, SectionHeading } from "./creation-ui";
import { ProjectCard } from "./project-card";

const layouts = [
  { id: "grid", icon: LayoutGrid, label: "Afficher en grille" },
  { id: "list", icon: List, label: "Afficher en liste" },
] as const;

export function ProjectList() {
  const { isAuthenticated } = useConvexAuth();
  const { results, status, loadMore } = usePaginatedQuery(api.comicProjects.listMine,
    isAuthenticated ? {} : "skip", { initialNumItems: 12 });
  const [layout, setLayout] = useState<"grid" | "list">("grid");
  const loading = status === "LoadingFirstPage";
  const single = results.length === 1;
  return (
    <section aria-labelledby="own-projects" className="@container/projects min-w-0 space-y-4">
      <SectionHeading id="own-projects" title="Mes projets" icon={Pencil} count={loading ? undefined : results.length} more={status !== "Exhausted"}>
        {results.length > 1 && (
          <div role="group" aria-label="Affichage des projets" className="flex shrink-0 divide-x-2 divide-(--site-ink) overflow-hidden rounded-md border-2 border-(--site-ink) bg-card shadow-[2px_2px_var(--site-shadow)]">
            {layouts.map(({ id, icon: Icon, label }) => (
              <Button
                key={id} type="button" variant="ghost" size="icon"
                title={label} aria-label={label} aria-pressed={layout === id}
                onClick={() => setLayout(id)}
                className="h-9 w-9 cursor-pointer border-0 focus-visible:-outline-offset-4 focus-visible:outline-2 focus-visible:outline-current aria-pressed:bg-(--site-yellow) aria-pressed:text-(--site-ink) sm:w-10"
              >
                <Icon className="size-[17px]" aria-hidden="true" />
              </Button>
            ))}
          </div>
        )}
      </SectionHeading>
      {loading ? <ComicLoading label="Chargement de vos projets…" /> : !results.length ? (
        <EmptyCollection
          title="Aucun projet enregistré"
          detail="Cliquez sur « Enregistrer » dans l’atelier pour retrouver votre BD ici."
          art={
            <div aria-hidden="true" className="relative my-2 grid h-[5.5rem] w-18 -rotate-6 place-items-center rounded-lg border-[3px] border-(--site-ink) bg-white text-(--site-ink) shadow-[4px_4px_0_var(--site-ink)]">
              <PanelsTopLeft className="size-14 fill-(--site-blue)" strokeWidth={1.5} />
              <Pencil className="absolute -right-7 bottom-1 size-14 rotate-3 fill-(--site-yellow)" strokeWidth={1.5} />
            </div>
          }
        >
          <Link to="/atelier" className={cn(buttonVariants(), publishButton)}>Ouvrir mon brouillon local</Link>
        </EmptyCollection>
      ) : (
        <ul className={cn("grid gap-5", !single && layout === "grid" && "@min-[33rem]:grid-cols-2 @min-[49rem]:grid-cols-3")}>
          {results.map((project) => <ProjectCard key={project._id} project={project} layout={single ? "single" : layout} />)}
        </ul>
      )}
      <ComicLoadMore status={status} onMore={() => loadMore(12)} />
    </section>
  );
}
