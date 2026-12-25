import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvex } from "convex/react";
import {
  createContext, lazy, Suspense, useContext, useEffect, useLayoutEffect, useMemo, useState, useSyncExternalStore, type ReactNode,
} from "react";
import type { PublicationOptions, SavedProject } from "@/lib/comic/cloud";
import { ComicRequestError } from "@/lib/comic/errors";
import { createPublicationQueue, inProgress, type PublicationSeries } from "@/lib/comic/publication-queue";

type Queue = ReturnType<typeof createPublicationQueue>;
const PublicationContext = createContext<Queue | null>(null);
const PublicationDock = lazy(() => import("./publication-dock").then(module => ({ default: module.PublicationDock })));

export function PublicationProvider({ owner, sessionId, children }: {
  owner?: string; sessionId?: string; children: ReactNode;
}) {
  const client = useConvex();
  const queue = useMemo(() => createPublicationQueue(owner, async ({ project, options, series }, report, signal) => {
    if (series && "creating" in series) {
      // Le suivi réactif du premier projet peut encore contenir son brouillon après le POST.
      const projectId = series.creating;
      let first = await client.query(api.comicProjects.getMine, { projectId });
      if (first && !first.publicationId) {
        first = await client.query(api.comicProjects.getMine, { projectId, revision: first.revision });
      }
      signal.throwIfAborted();
      if (!first?.publicationId || !first.seriesId || first.ownerId !== owner || first.chapter !== 1) {
        throw new ComicRequestError("Le premier chapitre n’a pas créé la série. Vérifiez la série avant de réessayer.", 409);
      }
      options = { ...options, seriesId: first.seriesId };
    }
    const { publishSavedComic } = await import("@/lib/comic/cloud");
    signal.throwIfAborted();
    return publishSavedComic(project, options, report, signal);
  }), [client, owner, sessionId]);
  useLayoutEffect(() => () => queue.reset(), [queue]);

  return (
    <PublicationContext.Provider value={queue}>
      {children}
      <PublicationActivity queue={queue} />
    </PublicationContext.Provider>
  );
}

function PublicationActivity({ queue }: { queue: Queue }) {
  const jobs = useSyncExternalStore(queue.subscribe, queue.snapshot, queue.snapshot);
  const pending = jobs.some(inProgress);
  useEffect(() => {
    if (!pending) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = true;
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [pending]);
  return jobs.length ? (
    <Suspense fallback={null}>
      <PublicationDock jobs={jobs} retry={queue.retry} remove={queue.remove} />
    </Suspense>
  ) : null;
}

export function useChapterPublication(project: SavedProject, onClose: () => void) {
  const queue = useContext(PublicationContext);
  if (!queue) throw new Error("PublicationProvider manquant");
  const jobs = useSyncExternalStore(queue.subscribe, queue.snapshot, queue.snapshot);
  const [id, setId] = useState(() => jobs.find(job =>
    job.project._id === project._id && job.state.phase !== "done")?.id);
  const job = jobs.find(item => item.id === id);
  const done = job?.state.phase === "done";
  useEffect(() => {
    if (done) onClose();
  }, [done, onClose]);

  const submit = (options: PublicationOptions, series?: PublicationSeries) => {
    const next = queue.enqueue({ project, options, series });
    if (next === undefined) return "Vérifiez votre connexion au compte avant de publier.";
    setId(next);
  };
  return {
    jobs, job, submit,
    busy: !!job && job.state.phase !== "failed",
    failure: job?.state.phase === "failed" ? job.state.message : undefined,
  };
}
