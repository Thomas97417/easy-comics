import { Link } from "@tanstack/react-router";
import { useConvexAuth } from "convex/react";
import { PanelsTopLeft } from "lucide-react";
import { useState } from "react";
import { toast } from "@/components/ui/toast";
import { useCompleteRouteList } from "@/hooks/use-route-list";
import type { OwnedSeries } from "@/lib/comic/cloud";
import { creationGroups, type CreationFilters } from "@/lib/comic/creations";
import { ownSeries, studioProjects } from "@/lib/comic/route-lists";
import { ComicCollectionHeader, ComicEmpty, ComicLoading } from "../comic-layout";
import { LayoutToggle, type CollectionLayout } from "../layout-toggle";
import { publishButton } from "./creation-ui";
import { NewCreation } from "./new-creation";
import { ActiveProjectFilters, ProjectControls, type ProjectCounts } from "./project-controls";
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

  return (
    <div className="@container/projects">
      <ComicCollectionHeader title="Mes créations">
        <ProjectControls filters={filters} onChange={setFilters} counts={counts} />
        <LayoutToggle label="Affichage des créations" value={layout} onChange={setLayout} segmented />
        <NewCreation series={series} onCreateSeries={() => setDialog("create")} />
      </ComicCollectionHeader>
      <ActiveProjectFilters filters={filters} onChange={setFilters} />
      {!groups ? <ComicLoading label="Chargement de vos créations…" /> : groups.length ? (
        <div className="grid gap-3.5" key={`${filters.visibility}-${filters.format}`}>
          {groups.map((group, index) => (
            <SeriesCard key={group.series?._id ?? "standalone"} group={group} layout={layout} onEdit={setDialog}
              defaultOpen={!group.series || index === 0 || !!filters.visibility} />
          ))}
        </div>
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
