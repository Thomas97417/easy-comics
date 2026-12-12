import { Link } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvexAuth, usePaginatedQuery } from "convex/react";
import { PanelsTopLeft } from "lucide-react";
import { useState } from "react";
import { cn } from "@/lib/utils";
import { ComicEmpty, ComicLoading, ComicLoadMore } from "../comic-layout";
import { LayoutToggle, type CollectionLayout } from "../layout-toggle";
import { publishButton, SectionHeading } from "./creation-ui";
import { ProjectCard } from "./project-card";

export function ProjectList() {
  const { isAuthenticated } = useConvexAuth();
  const { results, status, loadMore } = usePaginatedQuery(api.comicProjects.listMine,
    isAuthenticated ? {} : "skip", { initialNumItems: 12 });
  const [layout, setLayout] = useState<CollectionLayout>("grid");
  const loading = status === "LoadingFirstPage";
  const single = results.length === 1;
  return (
    <section aria-labelledby="own-projects" className="@container/projects min-w-0 space-y-5">
      <SectionHeading id="own-projects" title="Mes projets" count={loading ? undefined : results.length} more={status !== "Exhausted"}>
        {results.length > 1 && <LayoutToggle label="Affichage des projets" value={layout} onChange={setLayout} />}
      </SectionHeading>
      {loading ? <ComicLoading label="Chargement de vos projets…" /> : !results.length ? (
        <ComicEmpty
          icon={PanelsTopLeft}
          title="Aucun projet enregistré"
          detail="Cliquez sur « Enregistrer » dans l’atelier pour retrouver votre BD ici."
          action={<Link to="/atelier" className={publishButton}>Ouvrir mon brouillon local</Link>}
        />
      ) : (
        <ul className={cn("grid gap-5", !single && layout === "grid" && "@min-[33rem]:grid-cols-2 @min-[49rem]:grid-cols-3")}>
          {results.map((project) => <ProjectCard key={project._id} project={project} layout={single ? "single" : layout} />)}
        </ul>
      )}
      <ComicLoadMore status={status} onMore={() => loadMore(12)} />
    </section>
  );
}
