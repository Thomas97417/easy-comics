import { Link } from "@tanstack/react-router";
import { useConvexAuth } from "convex/react";
import { ChartNoAxesCombined, PanelsTopLeft } from "lucide-react";
import { useState } from "react";
import { toast } from "@/components/ui/toast";
import { useLocalProjects } from "@/hooks/use-local-projects";
import { useCompleteRouteList } from "@/hooks/use-route-list";
import type { OwnedSeries } from "@/lib/comic/cloud";
import { creationGroups, creations, isOnline, type CreationFilters } from "@/lib/comic/creations";
import { ownSeries, studioProjects } from "@/lib/comic/route-lists";
import { collectionNavButton, ComicCollectionHeader, ComicEmpty, ComicLoading } from "../comic-layout";
import { LayoutToggle, type CollectionLayout } from "../layout-toggle";
import { NewCreation } from "./new-creation";
import { ActiveProjectFilters, ProjectControls, type ProjectCounts } from "./project-controls";
import { SeriesCard } from "./series-card";
import { SeriesForm } from "./series-form";

export function ProjectList({ counts }: { counts?: ProjectCounts }) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const guest = !isAuthenticated && !isLoading;
  const local = useLocalProjects(true);
  const saved = useCompleteRouteList(studioProjects, isAuthenticated ? {} : "skip");
  const series = useCompleteRouteList(ownSeries, isAuthenticated ? {} : "skip");
  const [dialog, setDialog] = useState<"create" | OwnedSeries>();
  const [filters, setFilters] = useState<CreationFilters>({});
  const [layout, setLayout] = useState<CollectionLayout>("list");
  // Les brouillons restent accessibles pendant la pagination du compte et inversement.
  const accountReady = guest || !!(saved && series);
  const loading = !accountReady || local === undefined;
  const projects = creations(accountReady ? saved ?? [] : [], local);
  const groups = creationGroups(projects, accountReady ? series ?? [] : [], filters);
  const active = projects.filter(p => !p.folder);
  const online = active.filter(isOnline).length;
  const projectCounts = loading ? counts : { all: active.length, public: online, private: active.length - online };

  return (
    <div className="@container/projects">
      <ComicCollectionHeader title="Mes créations">
        {isAuthenticated && <Link to="/mes-creations" search={{ statistiques: 30 }} className={collectionNavButton}>
          <ChartNoAxesCombined aria-hidden="true" /> Tableau de bord
        </Link>}
        {!filters.folder && <ProjectControls filters={filters} onChange={setFilters} counts={projectCounts} guest={!isAuthenticated} />}
        <LayoutToggle label="Affichage des créations" value={layout} onChange={setLayout} segmented />
        <NewCreation series={series} onCreateSeries={guest ? undefined : () => setDialog("create")} />
      </ComicCollectionHeader>
      {guest && <p className="mb-4 text-sm text-muted-foreground">
        Les brouillons de cet appareil restent dans ce navigateur.{" "}
        <Link to="/sign-in" search={{ retour: "/mes-creations" }} className="font-semibold text-primary hover:underline">
          Se connecter
        </Link> pour retrouver aussi les projets du compte.
      </p>}
      {local === null && <p role="alert" className="mb-4 text-sm text-destructive">
        Impossible de lire les brouillons de cet appareil. Vérifiez les autorisations de stockage du navigateur.
      </p>}
      <div role="group" aria-label="Dossiers des créations" className="mb-5 flex flex-wrap gap-4 border-b">
        {([["Projets", undefined], ["Archives", "archive"], ["Corbeille", "trash"]] as const).map(([label, folder]) => (
          <button key={label} type="button" aria-pressed={filters.folder === folder} onClick={() => setFilters({ folder })}
            className="-mb-px flex min-h-10 cursor-pointer items-center gap-1.5 border-b-2 border-transparent text-sm font-semibold text-muted-foreground hover:text-foreground aria-pressed:border-primary aria-pressed:text-primary">
            {label}
            {!loading && <span className="text-xs tabular-nums">{projects.filter(p => p.folder === folder).length}</span>}
          </button>
        ))}
      </div>
      {filters.folder && <p className="mb-4 text-sm text-muted-foreground">{filters.folder === "archive"
        ? "Les chapitres en ligne restent visibles. Restaurez le projet pour le modifier."
        : "Les projets restent ici jusqu’à leur suppression définitive. La restauration ne remet aucun chapitre en ligne."}</p>}
      <ActiveProjectFilters filters={filters} onChange={setFilters} />
      {groups.length ? (
        <div className="grid gap-3.5" key={`${filters.source}-${filters.visibility}-${filters.format}-${filters.folder}`}>
          {groups.map((group, index) => (
            <SeriesCard key={group.series?._id ?? "standalone"} group={group} layout={layout} onEdit={setDialog}
              defaultOpen={!group.series || index === 0 || !!filters.visibility || !!filters.source} />
          ))}
        </div>
      ) : loading || local === null ? null : filters.folder ? (
        <p role="status" className="py-8 text-center text-sm text-muted-foreground">
          {filters.folder === "archive" ? "Aucun projet archivé." : "La corbeille est vide."}
        </p>
      ) : filters.format || filters.visibility || filters.source ? (
        <p role="status" className="py-8 text-center text-sm text-muted-foreground">Aucune création pour ces filtres.</p>
      ) : (
        <ComicEmpty icon={PanelsTopLeft} title="Aucune création enregistrée"
          detail="Choisissez « Créer » pour commencer une BD ou un webtoon. Vos projets apparaîtront ici." />
      )}
      {loading && <ComicLoading label="Chargement de vos créations…" />}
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
