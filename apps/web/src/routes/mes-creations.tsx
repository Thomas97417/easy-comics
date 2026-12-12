import { createFileRoute, redirect } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvexAuth, useQuery } from "convex/react";
import { FilePlus2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ComicPageIntro, comicButton, comicWidth } from "@/components/comics/comic-layout";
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
  head: () => ({ meta: [{ title: "Mes créations — Easy Comics" }] }),
  component: CreationsPage,
});

function CreationsPage() {
  const navigate = Route.useNavigate();
  const { publier } = Route.useSearch();
  const { isAuthenticated } = useConvexAuth();
  const project = useQuery(api.comicProjects.getMine, publier && isAuthenticated ? { projectId: publier } : "skip");
  return (
    <main>
      <ComicPageIntro title="Mes créations" actions={
        <Button
          type="button" className={comicButton} disabled={!isAuthenticated}
          onClick={() => void navigate({ to: "/atelier", search: { brouillon: crypto.randomUUID() } })}
        >
          <FilePlus2 className="size-4" aria-hidden="true" /> Nouveau projet
        </Button>
      }>
        <p className="text-sm leading-6 text-muted-foreground sm:text-base">Reprenez vos projets enregistrés et publiez-les dans le catalogue.</p>
      </ComicPageIntro>
      <div className={cn(comicWidth, "grid gap-8 py-7 sm:py-9 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]")}>
        <section aria-labelledby="own-projects" className="min-w-0 space-y-3">
          <div className="flex min-h-10 items-center"><h2 id="own-projects" className="text-xl font-extrabold">Mes projets</h2></div>
          <ProjectList />
        </section>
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
