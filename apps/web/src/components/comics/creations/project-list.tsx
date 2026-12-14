import { Link } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvexAuth, usePaginatedQuery } from "convex/react";
import { Globe, LockKeyhole, PanelsTopLeft } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { ComicEmpty, ComicLoading, ComicLoadMore } from "../comic-layout";
import type { CollectionLayout } from "../layout-toggle";
import { creationButton, publishButton, SectionHeading } from "./creation-ui";
import { ProjectCard } from "./project-card";
import { ProjectControls, type ProjectVisibility } from "./project-controls";

function EmptyProjects({ visibility, onReset }: { visibility: ProjectVisibility; onReset: () => void }) {
  if (visibility === "all") {
    return (
      <ComicEmpty
        icon={PanelsTopLeft}
        title="Aucun projet enregistré"
        detail="Cliquez sur « Enregistrer » dans l’atelier pour retrouver votre BD ici."
        action={<Link to="/atelier" className={publishButton}>Ouvrir mon brouillon local</Link>}
      />
    );
  }

  const published = visibility === "public";
  return (
    <ComicEmpty
      icon={published ? Globe : LockKeyhole}
      title={published ? "Aucun projet public" : "Aucun projet privé"}
      detail={published ? "Vos projets publiés apparaîtront ici." : "Vos projets non publiés apparaîtront ici."}
      action={
        <Button type="button" variant="secondary" className={creationButton} onClick={onReset}>
          Afficher tous les projets
        </Button>
      }
    />
  );
}

export function ProjectList({ counts }: { counts?: Record<ProjectVisibility, number> }) {
  const { isAuthenticated } = useConvexAuth();
  const [visibility, setVisibility] = useState<ProjectVisibility>("all");
  const [layout, setLayout] = useState<CollectionLayout>("grid");
  const { results, status, loadMore } = usePaginatedQuery(
    api.comicProjects.listMine,
    isAuthenticated ? { visibility: visibility === "all" ? undefined : visibility } : "skip",
    { initialNumItems: 12 },
  );
  const loading = status === "LoadingFirstPage";
  const single = results.length === 1;
  const gallery = !single && layout === "grid";
  return (
    <section aria-labelledby="own-projects" className="@container/projects min-w-0 space-y-5">
      <SectionHeading id="own-projects" title="Mes projets" count={counts?.[visibility]}>
        <ProjectControls
          visibility={visibility} onVisibilityChange={setVisibility}
          layout={loading || results.length > 1 ? layout : undefined} onLayoutChange={setLayout}
        />
      </SectionHeading>
      {loading ? <ComicLoading label="Chargement de vos projets…" /> : !results.length ? (
        <EmptyProjects visibility={visibility} onReset={() => setVisibility("all")} />
      ) : (
        <ul className={cn(
          "grid gap-4",
          gallery && "@min-[30rem]/projects:grid-cols-2 @min-[49rem]/projects:grid-cols-[repeat(auto-fit,minmax(15rem,1fr))] @min-[49rem]/projects:gap-5",
        )}>
          {results.map((project) => <ProjectCard key={project._id} project={project} layout={single ? "single" : layout} />)}
        </ul>
      )}
      <ComicLoadMore status={status} onMore={() => loadMore(12)} />
    </section>
  );
}
