import { createFileRoute } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { lazy, Suspense, useEffect } from "react";
import { ComicCollectionPage, ComicLoading } from "@/components/comics/comic-layout";
import { ProjectList } from "@/components/comics/creations/project-list";
import { PublishDialog } from "@/components/comics/creations/publish-dialog";

const Dashboard = lazy(() => import("@/components/comics/dashboard/dashboard"));

export const Route = createFileRoute("/mes-creations")({
  validateSearch: (search: Record<string, unknown>): { publier?: string; statistiques?: 7 | 30 | 90 } => ({
    statistiques: search.statistiques === 7 || search.statistiques === 30 || search.statistiques === 90 ? search.statistiques : undefined,
    publier: typeof search.publier === "string" && search.publier.length <= 64 ? search.publier : undefined,
  }),
  loader: ({ context, preload }) => {
    if (preload) context.privatePrefetch.creations();
  },
  head: () => ({ meta: [{ title: "Mes créations — Trame" }] }),
  component: CreationsPage,
});

function CreationsPage() {
  const { statistiques } = Route.useSearch();
  if (statistiques) return (
    <ComicCollectionPage className="py-6 sm:py-9">
      <Suspense fallback={<ComicLoading label="Chargement du tableau de bord…" />}>
        <Dashboard period={statistiques} />
      </Suspense>
    </ComicCollectionPage>
  );
  return <Creations />;
}

function Creations() {
  const navigate = Route.useNavigate();
  const { publier } = Route.useSearch();
  const { isAuthenticated } = useConvexAuth();
  const result = useQuery(api.comicCreations.countMine, isAuthenticated ? {} : "skip");
  const initialize = useMutation(api.comicCreations.initializeMine);
  const needsInitialization = result && "needsInitialization" in result;
  const counts = needsInitialization ? undefined : result;
  useEffect(() => {
    if (needsInitialization) void initialize({}).catch(console.error);
  }, [initialize, needsInitialization]);
  const project = useQuery(api.comicProjects.getMine, publier && isAuthenticated ? { projectId: publier } : "skip");
  return (
    <ComicCollectionPage className="pt-4 pb-12 sm:pt-7 sm:pb-16">
      <ProjectList counts={counts?.projects} />
      {publier && (
        <PublishDialog
          key={publier} project={project}
          onClose={() => void navigate({ search: { publier: undefined }, replace: true, resetScroll: false })}
        />
      )}
    </ComicCollectionPage>
  );
}
