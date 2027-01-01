import { Link, useHydrated } from "@tanstack/react-router";
import { useConvexAuth, usePaginatedQuery } from "convex/react";
import { ArrowRight, ChevronRight } from "lucide-react";
import { lazy, Suspense, useEffect } from "react";
import { comicWidth } from "@/components/comics/comic-layout";
import { CreationDetails, CreationSource } from "@/components/comics/creations/creation-details";
import { Skeleton } from "@/components/ui/skeleton";
import { useLocalProjects } from "@/hooks/use-local-projects";
import { creations } from "@/lib/comic/creations";
import { projectSearch, type Project } from "@/lib/comic/project-groups";
import { studioProjects } from "@/lib/comic/route-lists";
import { projectKey } from "@/lib/comic/studio-session";
import { cn } from "@/lib/utils";

const CreationCover = lazy(() => import("@/components/comics/creations/project-cover").then(m => ({ default: m.CreationCover })));
const limit = 3;
const coverClass = "h-20 w-16 shrink-0 rounded-md sm:h-24 sm:w-[4.5rem]";

function RecentCreation({ project }: { project: Project }) {
  return (
    <li className="min-w-0">
      <Link to="/atelier" search={projectSearch(project)}
        className="group flex h-full items-center gap-3 rounded-xl border bg-card p-3 hover:border-primary/60 focus-visible:ring-2 focus-visible:ring-ring sm:gap-4">
        <Suspense fallback={<Skeleton className={coverClass} />}>
          <CreationCover project={project} className={coverClass} lightweight />
        </Suspense>
        <div className="min-w-0 flex-1">
          <span className="sr-only">Reprendre dans l’atelier </span>
          <h3 className="mb-1 line-clamp-2 text-[15px] leading-snug font-bold tracking-tight wrap-anywhere group-hover:text-primary sm:text-base">
            {project.title}
          </h3>
          <CreationDetails project={project} />
          <div className="mt-1 flex"><CreationSource project={project} /></div>
        </div>
        <ChevronRight className="size-4 shrink-0 text-muted-foreground group-hover:text-primary" aria-hidden="true" />
      </Link>
    </li>
  );
}

export function RecentCreations() {
  const hydrated = useHydrated();
  const { isAuthenticated } = useConvexAuth();
  if (!hydrated) return null;
  return <CreationShelf account={isAuthenticated} />;
}

function CreationShelf({ account }: { account: boolean }) {
  const local = useLocalProjects();
  const { results, status, loadMore } = usePaginatedQuery(studioProjects.query, account ? {} : "skip", { initialNumItems: limit });
  const projects = creations(account ? results : [], local).filter(item => !item.folder).slice(0, limit);
  // Les archives peuvent occuper toute une page. Inutile de lire le reste une fois le classement établi.
  const oldest = results.at(-1)?.updatedAt;
  const more = projects.length < limit || (oldest ?? 0) > (projects.at(-1)?.updatedAt ?? 0);
  useEffect(() => {
    if (more && status === "CanLoadMore") loadMore(limit);
  }, [more, status, loadMore]);
  if (!projects.length) return null;

  return (
    <section aria-labelledby="recent-creations-title" className="border-b">
      <div className={cn(comicWidth, "py-7 sm:py-9")}>
        <div className="mb-4 flex items-center justify-between gap-2 sm:mb-5">
          <h2 id="recent-creations-title" className="comic-type section-title text-[clamp(1.2rem,5.75vw,2.4rem)]">
            Mes créations récentes
          </h2>
          <Link to="/mes-creations" aria-label="Voir toutes mes créations"
            className="group flex min-h-11 shrink-0 items-center gap-2 text-xs font-semibold hover:text-primary sm:gap-3 sm:text-sm">
            Tout voir <ArrowRight className="size-5 motion-safe:transition-transform motion-safe:group-hover:translate-x-1" aria-hidden="true" />
          </Link>
        </div>
        <ul className="grid gap-3 lg:grid-cols-3 lg:gap-5">
          {projects.map(project => <RecentCreation key={projectKey(projectSearch(project))} project={project} />)}
        </ul>
      </div>
    </section>
  );
}
