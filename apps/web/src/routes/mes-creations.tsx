import { createFileRoute, redirect } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvexAuth, useQuery } from "convex/react";
import { ArrowDown, Plus } from "lucide-react";
import { comicWidth } from "@/components/comics/comic-layout";
import { Button } from "@/components/ui/button";
import { publishButton } from "@/components/comics/creations/creation-ui";
import { ProjectList } from "@/components/comics/creations/project-list";
import { PublishDialog } from "@/components/comics/creations/publish-dialog";
import { MySeries } from "@/components/comics/creations/series-list";
import { cn } from "@/lib/utils";
import "@/components/comics/creations/creations.css";

export const Route = createFileRoute("/mes-creations")({
  validateSearch: (search: Record<string, unknown>): { publier?: string } => ({
    publier: typeof search.publier === "string" && search.publier.length <= 64 ? search.publier : undefined,
  }),
  beforeLoad: ({ context, location }) => {
    if (!context.isAuthenticated) throw redirect({ to: "/sign-in", search: { retour: location.href } });
  },
  head: () => ({ meta: [{ title: "Mes créations — Easy Comics" }] }),
  component: CreationsPage,
});

function CreationsPage() {
  const navigate = Route.useNavigate();
  const { publier } = Route.useSearch();
  const { isAuthenticated } = useConvexAuth();
  const project = useQuery(api.comicProjects.getMine, publier && isAuthenticated ? { projectId: publier } : "skip");
  return (
    <main className={cn(comicWidth, "pt-5 pb-12 sm:pt-7 sm:pb-16")}>
      <header className="creations-banner creation-panel flex flex-col items-start gap-4 overflow-hidden rounded-lg px-4 py-5 sm:px-7 sm:pt-8 sm:pb-6 lg:px-10">
        <h1 className="comic-type -rotate-2">Mes <span className="comic-outline">créations</span></h1>
        <div className="flex flex-col items-start gap-2 md:flex-row md:items-center md:gap-4">
          <Button
            type="button" className={cn(publishButton, "gap-1 px-2.5 text-xs sm:h-11 sm:gap-2 sm:px-4 sm:text-sm")} disabled={!isAuthenticated}
            onClick={() => void navigate({ to: "/atelier", search: { brouillon: crypto.randomUUID() } })}
          >
            <Plus className="size-4 sm:size-5" strokeWidth={3} aria-hidden="true" /> Nouveau projet
          </Button>
          <a href="#own-series" className="flex min-h-9 items-center gap-1 text-[13px] font-extrabold hover:underline lg:hidden">
            Mes séries <ArrowDown aria-hidden="true" className="size-4" strokeWidth={3} />
          </a>
        </div>
        <div className="creations-art">
          <img src="/comic/creations.webp" alt="" width={1536} height={512} fetchPriority="high" />
        </div>
      </header>
      <div className="mt-7 grid items-start gap-8 sm:mt-8 lg:grid-cols-[minmax(0,1fr)_30%] xl:gap-10">
        <ProjectList />
        <MySeries />
      </div>
      {publier && (
        <PublishDialog
          key={publier} project={project}
          onClose={() => void navigate({ search: { publier: undefined }, replace: true })}
        />
      )}
    </main>
  );
}
