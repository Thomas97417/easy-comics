import { Link } from "@tanstack/react-router";
import { useConvexAuth } from "convex/react";
import { ArrowDown, Globe, LockKeyhole, PanelsTopLeft } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { useRouteList } from "@/hooks/use-route-list";
import { formatArgs, type FormatFilter } from "@/lib/comic/series-sort";
import { projects } from "@/lib/comic/route-lists";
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
        action={<Link to="/atelier" search={{ local: true }} className={publishButton}>Ouvrir mon brouillon local</Link>}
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
  const [format, setFormat] = useState<FormatFilter>();
  const [visibility, setVisibility] = useState<ProjectVisibility>("all");
  const [layout, setLayout] = useState<CollectionLayout>("list");
  const { results, status, loadMore } = useRouteList(
    projects, !isAuthenticated ? "skip" : { ...formatArgs(format), ...(visibility !== "all" && { visibility }) },
  );
  const loading = status === "LoadingFirstPage";
  return (
    <section aria-labelledby="own-projects" className="@container/projects min-w-0 space-y-5">
      <SectionHeading id="own-projects" title="Mes projets" count={format ? undefined : counts?.[visibility]}>
        <a
          href="#own-series" aria-label="Aller à mes séries"
          className="flex min-h-10 items-center gap-1 text-[13px] font-semibold text-primary hover:underline lg:hidden"
        >
          Séries
          <ArrowDown aria-hidden="true" className="size-3.5 @max-[19rem]/projects:hidden" />
        </a>
        <ProjectControls
          format={format} onFormatChange={setFormat}
          visibility={visibility} onVisibilityChange={setVisibility}
          layout={loading || results.length > 0 ? layout : undefined} onLayoutChange={setLayout}
        />
      </SectionHeading>
      {loading ? <ComicLoading label="Chargement de vos projets…" /> : !results.length && format ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Aucun projet pour cette sélection.</p>
      ) : !results.length ? (
        <EmptyProjects visibility={visibility} onReset={() => setVisibility("all")} />
      ) : (
        <ul className={layout === "grid"
          ? "grid gap-x-3 gap-y-7 @min-[17.25rem]/projects:grid-cols-2 @min-[36rem]/projects:grid-cols-3 @min-[36rem]/projects:gap-x-5 @min-[36rem]/projects:gap-y-9"
          : "grid gap-4"
        }>
          {results.map((project) => <ProjectCard key={project._id} project={project} layout={layout} />)}
        </ul>
      )}
      <ComicLoadMore status={status} onMore={loadMore} />
    </section>
  );
}
