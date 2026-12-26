import { Link } from "@tanstack/react-router";
import { useConvexAuth } from "convex/react";
import { ChartNoAxesCombined, PanelsTopLeft } from "lucide-react";
import { useState } from "react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { toast } from "@/components/ui/toast";
import { useCompleteRouteList } from "@/hooks/use-route-list";
import type { OwnedSeries } from "@/lib/comic/cloud";
import { creationGroups, type CreationFilters } from "@/lib/comic/creations";
import { ownSeries, studioProjects } from "@/lib/comic/route-lists";
import { ComicEmpty, ComicLoading } from "../comic-layout";
import { LayoutToggle, type CollectionLayout } from "../layout-toggle";
import { publishButton } from "./creation-ui";
import { NewCreation } from "./new-creation";
import { ActiveFilters, ProjectControls, type ProjectCounts } from "./project-controls";
import { SeriesCard } from "./series-card";
import { SeriesForm } from "./series-form";

export function ProjectList({ counts }: { counts?: ProjectCounts }) {
  const { isAuthenticated } = useConvexAuth();
  const projects = useCompleteRouteList(studioProjects, isAuthenticated ? {} : "skip");
  const series = useCompleteRouteList(ownSeries, isAuthenticated ? {} : "skip");
  const [dialog, setDialog] = useState<"create" | OwnedSeries>();
  const [filters, setFilters] = useState<CreationFilters>({});
  const [layout, setLayout] = useState<CollectionLayout>("list");
  const groups = projects && series && creationGroups(projects, series, filters);
  const active = projects?.filter(p => !p.folder);
  const online = active?.filter(p => p.publicationId && !p.publicationIsPrivate).length ?? 0;
  const projectCounts = active ? { all: active.length, public: online, private: active.length - online } : counts;

  return (
    <div className="@container/projects">
      <header className="mb-4 flex flex-wrap items-center justify-between gap-2 @min-[30rem]/projects:mb-6">
        <h1 className="comic-type flex items-center gap-2 text-[clamp(1.25rem,4cqw,2.25rem)] @min-[26rem]/projects:gap-3 @min-[30rem]/projects:text-[clamp(1.65rem,4cqw,2.25rem)]">
          <img alt="" src="/trame.svg" className="hidden w-[0.94em] @min-[25rem]/projects:block" />
          Mes créations
        </h1>
        <div className="ml-auto flex flex-wrap items-center justify-end gap-1 @min-[30rem]/projects:gap-3">
          <Link to="/mes-creations" search={{ statistiques: 30 }}
            className={cn(buttonVariants({ variant: "outline" }), "h-10 gap-2 rounded-lg text-sm font-semibold")}>
            <ChartNoAxesCombined aria-hidden="true" /> Tableau de bord
          </Link>
          {!filters.folder && <ProjectControls filters={filters} onChange={setFilters} counts={projectCounts} />}
          <LayoutToggle label="Affichage des créations" value={layout} onChange={setLayout} segmented />
          <NewCreation series={series} onCreateSeries={() => setDialog("create")} />
        </div>
      </header>
      <div role="group" aria-label="Dossiers des créations" className="mb-5 flex flex-wrap gap-4 border-b">
        {([["Projets", undefined], ["Archives", "archive"], ["Corbeille", "trash"]] as const).map(([label, folder]) => (
          <button key={label} type="button" aria-pressed={filters.folder === folder} onClick={() => setFilters({ folder })}
            className="-mb-px flex min-h-10 cursor-pointer items-center gap-1.5 border-b-2 border-transparent text-sm font-semibold text-muted-foreground hover:text-foreground aria-pressed:border-primary aria-pressed:text-primary">
            {label}
            {projects && <span className="text-xs tabular-nums">{projects.filter(p => p.folder === folder).length}</span>}
          </button>
        ))}
      </div>
      {filters.folder && <p className="mb-4 text-sm text-muted-foreground">{filters.folder === "archive"
        ? "Les chapitres en ligne restent visibles. Restaurez le projet pour le modifier."
        : "Les projets restent ici jusqu’à leur suppression définitive. La restauration ne remet aucun chapitre en ligne."}</p>}
      <ActiveFilters filters={filters} onChange={setFilters} />
      {!groups ? <ComicLoading label="Chargement de vos créations…" /> : groups.length ? (
        <div className="grid gap-3.5" key={`${filters.visibility}-${filters.format}-${filters.folder}`}>
          {groups.map((group, index) => (
            <SeriesCard key={group.series?._id ?? "standalone"} group={group} layout={layout} onEdit={setDialog}
              defaultOpen={!group.series || index === 0 || !!filters.visibility} />
          ))}
        </div>
      ) : filters.folder ? (
        <p role="status" className="py-8 text-center text-sm text-muted-foreground">
          {filters.folder === "archive" ? "Aucun projet archivé." : "La corbeille est vide."}
        </p>
      ) : filters.format || filters.visibility ? (
        <p role="status" className="py-8 text-center text-sm text-muted-foreground">Aucune création pour ces filtres.</p>
      ) : (
        <ComicEmpty icon={PanelsTopLeft} title="Aucune création enregistrée"
          detail="Créez un projet ou une série. Les brouillons enregistrés sur votre compte apparaîtront ici."
          action={<Link to="/atelier" search={{ local: true }} className={publishButton}>Ouvrir mon brouillon local</Link>} />
      )}
      {dialog && (
        <SeriesForm
          series={dialog === "create" ? undefined : dialog}
          onCancel={() => setDialog(undefined)}
          onSaved={() => {
            if (dialog === "create") setFilters({});
            toast.success(dialog === "create" ? "Série créée." : "Série mise à jour.");
            setDialog(undefined);
          }}
        />
      )}
    </div>
  );
}
