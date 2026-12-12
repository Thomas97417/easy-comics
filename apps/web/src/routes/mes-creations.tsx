import { createFileRoute, redirect } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvexAuth, useQuery } from "convex/react";
import { Plus } from "lucide-react";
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
    <main className="mx-auto w-full max-w-[80rem] px-4 py-5 sm:px-8 sm:py-8 lg:px-10">
      <header className="creations-banner creation-band creation-panel flex flex-col items-start gap-3 rounded-2xl px-4 py-5 sm:gap-4 sm:px-8 sm:py-6 lg:px-10">
        <h1 className="creation-heading">Mes <span className="text-[#ffda65]">créations</span></h1>
        <Button
          type="button" className={cn(publishButton, "px-2.5 text-xs sm:h-11 sm:px-4 sm:text-sm")} disabled={!isAuthenticated}
          onClick={() => void navigate({ to: "/atelier", search: { brouillon: crypto.randomUUID() } })}
        >
          <Plus className="size-4 sm:size-5" strokeWidth={3} aria-hidden="true" /> Nouveau projet
        </Button>
        <div className="creations-art" aria-hidden="true">
          <div className="hidden sm:block"><img src="/comic/la-ville-basse.webp" alt="" /></div>
          <div><img src="/comic/le-messager.webp" alt="" /></div>
        </div>
      </header>
      <div className="mt-7 grid items-start gap-8 pb-6 sm:mt-9 lg:grid-cols-[minmax(0,1fr)_30%] xl:gap-10">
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
