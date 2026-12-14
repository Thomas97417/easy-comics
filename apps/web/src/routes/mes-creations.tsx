import { createFileRoute, redirect } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { ArrowDown } from "lucide-react";
import { useEffect } from "react";
import { ComicCollectionPage, comicHeadline } from "@/components/comics/comic-layout";
import { ProjectList } from "@/components/comics/creations/project-list";
import { PublishDialog } from "@/components/comics/creations/publish-dialog";
import { MySeries } from "@/components/comics/creations/series-list";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/mes-creations")({
  validateSearch: (search: Record<string, unknown>): { publier?: string } => ({
    publier: typeof search.publier === "string" && search.publier.length <= 64 ? search.publier : undefined,
  }),
  beforeLoad: ({ context, location }) => {
    if (!context.isAuthenticated) throw redirect({ to: "/sign-in", search: { retour: location.href } });
  },
  head: () => ({ meta: [{ title: "Mes créations — Trame" }] }),
  component: CreationsPage,
});

function CreationsPage() {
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
    <ComicCollectionPage className="pb-12 sm:pb-16">
      <header className="flex flex-wrap items-center justify-between gap-5 border-b py-8 sm:py-12">
        <h1 className={cn(comicHeadline, "text-[clamp(2.5rem,7.5vw,5.25rem)]")}>
          Mes créations<span className="text-brand">.</span>
        </h1>
        <a href="#own-series" className="flex min-h-11 items-center gap-1 text-sm font-semibold hover:underline lg:hidden">
          Mes séries <ArrowDown aria-hidden="true" className="size-4" />
        </a>
      </header>
      <div className="mt-7 grid items-start gap-8 sm:mt-8 lg:grid-cols-[minmax(0,1fr)_30%] xl:gap-10">
        <ProjectList counts={counts?.projects} />
        <MySeries count={counts?.series} />
      </div>
      {publier && (
        <PublishDialog
          key={publier} project={project}
          onClose={() => void navigate({ search: { publier: undefined }, replace: true })}
        />
      )}
    </ComicCollectionPage>
  );
}
