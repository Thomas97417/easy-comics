import { Link } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvexAuth, usePaginatedQuery } from "convex/react";
import { Globe, LockKeyhole, PanelsTopLeft, Pencil } from "lucide-react";
import { useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ComicLoading, ComicLoadMore } from "../comic-layout";
import { EmptyCollection, publishButton, readButton, SectionHeading } from "./creation-ui";
import { ProjectCard } from "./project-card";
import { ProjectControls, type ProjectLayout, type ProjectVisibility } from "./project-controls";

function EmptyProjects({ visibility, onReset }: { visibility: ProjectVisibility; onReset: () => void }) {
  if (visibility !== "all") {
    const published = visibility === "public";
    const Icon = published ? Globe : LockKeyhole;
    return (
      <EmptyCollection
        title={published ? "Aucun projet public" : "Aucun projet privé"}
        detail={published ? "Vos projets publiés apparaîtront ici." : "Vos projets non publiés apparaîtront ici."}
        art={<Icon aria-hidden="true" className={cn("size-16 text-(--site-ink)", published ? "fill-(--site-blue)" : "fill-(--site-yellow)")} />}
      >
        <Button type="button" className={readButton} onClick={onReset}>Afficher tous les projets</Button>
      </EmptyCollection>
    );
  }
  return (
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
  );
}

export function ProjectList() {
  const { isAuthenticated } = useConvexAuth();
  const [visibility, setVisibility] = useState<ProjectVisibility>("all");
  const [layout, setLayout] = useState<ProjectLayout>("grid");
  const { results, status, loadMore } = usePaginatedQuery(
    api.comicProjects.listMine,
    isAuthenticated ? { visibility: visibility === "all" ? undefined : visibility } : "skip",
    { initialNumItems: 12 },
  );
  const loading = status === "LoadingFirstPage";
  const single = results.length === 1;
  return (
    <section aria-labelledby="own-projects" className="@container/projects min-w-0 space-y-4">
      <SectionHeading id="own-projects" title="Mes projets" icon={Pencil} count={loading ? undefined : results.length} more={status !== "Exhausted"}>
        <ProjectControls
          visibility={visibility} onVisibilityChange={setVisibility}
          layout={loading || results.length > 1 ? layout : undefined} onLayoutChange={setLayout}
        />
      </SectionHeading>
      {loading ? <ComicLoading label="Chargement de vos projets…" /> : !results.length ? (
        <EmptyProjects visibility={visibility} onReset={() => setVisibility("all")} />
      ) : (
        <ul className={cn("grid gap-5", !single && layout === "grid" && "@min-[33rem]:grid-cols-2 @min-[49rem]:grid-cols-3")}>
          {results.map((project) => <ProjectCard key={project._id} project={project} layout={single ? "single" : layout} />)}
        </ul>
      )}
      <ComicLoadMore status={status} onMore={() => loadMore(12)} />
    </section>
  );
}
