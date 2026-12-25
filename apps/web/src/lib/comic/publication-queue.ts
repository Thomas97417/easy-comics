import type { OwnedSeries, PublicationOptions, PublicationProgress, PublicationResult, SavedProject } from "./cloud";
import { comicActionMessage, ComicRequestError } from "./errors";

// Un deuxième chapitre peut être validé avant que le premier ait créé la série.
export type PublicationSeries =
  | Pick<OwnedSeries, "_id" | "title" | "chapterCount">
  | { _id?: undefined; creating: SavedProject["_id"]; title: string; chapterCount: 0 };

export type PublicationRequest = {
  project: SavedProject;
  options: PublicationOptions;
  series?: PublicationSeries;
};

export type PublicationJob = PublicationRequest & {
  id: number;
  state: PublicationProgress
    | { phase: "queued" }
    | { phase: "failed"; message: string }
    | { phase: "done"; result: PublicationResult };
};

type Publish = (request: PublicationRequest, report: (value: PublicationProgress) => void, signal: AbortSignal) => Promise<PublicationResult>;

export function inProgress(job: PublicationJob) {
  return job.state.phase !== "failed" && job.state.phase !== "done";
}

export function sameSeries(a: PublicationRequest, b: PublicationRequest) {
  const first = a.options.seriesId ?? a.project.seriesId;
  const second = b.options.seriesId ?? b.project.seriesId;
  if (first && second) return first === second;
  if (!first && !second) {
    const origin = (item: PublicationRequest) => item.series && "creating" in item.series ? item.series.creating : item.project._id;
    return origin(a) === origin(b);
  }
  // Un chapitre peut avoir été choisi avant que l’identifiant de la série soit connu.
  const name = a.series?.title;
  return a.project.webtoon === b.project.webtoon && !!name && name === b.series?.title;
}

export function blocked(job: PublicationJob, jobs: readonly PublicationJob[]) {
  return jobs.some(previous => previous.id < job.id && previous.state.phase === "failed" && sameSeries(previous, job));
}

// Tant que la série n’existe pas, ces envois ne peuvent pas aboutir sans le premier.
export function waitingForCreation(job: PublicationJob, jobs: readonly PublicationJob[]) {
  if (!job.options.seriesTitle || job.state.phase === "done") return [];
  return jobs.filter(item => item.state.phase === "queued" && item.series && "creating" in item.series &&
    item.series.creating === job.project._id);
}

// Un seul rendu à la fois. On ne charge les archives et les images qu’au tour du chapitre.
export function createPublicationQueue(owner: string | undefined, publish: Publish) {
  let entries: PublicationJob[] = [];
  let nextId = 0;
  let active: AbortController | undefined;
  const listeners = new Set<() => void>();

  function replace(jobs: PublicationJob[]) {
    entries = jobs;
    for (const listener of listeners) listener();
  }

  function update(id: number, state: PublicationJob["state"]) {
    replace(entries.map(entry => entry.id === id ? { ...entry, state } : entry));
  }

  async function drain() {
    if (active) return;
    const job = entries.find(item => item.state.phase === "queued" && !blocked(item, entries));
    if (!job) return;
    const controller = new AbortController();
    active = controller;
    const report = (progress: PublicationProgress) => {
      if (active === controller && !controller.signal.aborted) update(job.id, progress);
    };
    try {
      report({ phase: "preparing", completed: 0, total: job.project.pageCount });
      if (job.options.publishAt !== undefined && job.options.publishAt <= Date.now()) {
        throw new ComicRequestError("La date prévue est passée. Choisissez une nouvelle date de publication.", 400);
      }
      const result = await publish(job, report, controller.signal);
      if (active === controller) update(job.id, { phase: "done", result });
    } catch (error) {
      if (active !== controller) return;
      controller.abort();
      update(job.id, {
        phase: "failed",
        message: comicActionMessage(error, "La publication a échoué. Vérifiez votre connexion et les images du projet."),
      });
    } finally {
      if (active === controller) {
        active = undefined;
        void drain();
      }
    }
  }

  function enqueue(request: PublicationRequest) {
    if (!owner || request.project.ownerId !== owner) return;
    const previous = entries.find(item => item.project._id === request.project._id);
    if (previous && inProgress(previous)) return previous.id;
    const retry = previous?.state.phase === "failed";
    const { project, options, series } = request;
    const job: PublicationJob = {
      id: retry ? previous.id : ++nextId, project, options, state: { phase: "queued" },
      series: series?._id ? { _id: series._id, title: series.title, chapterCount: series.chapterCount } : series,
    };
    // Réessayer à la même place évite d'inverser les chapitres après un échec.
    replace(retry ? entries.map(item => item === previous ? job : item) : [...entries.filter(item => item !== previous), job]);
    void drain();
    return job.id;
  }

  return {
    enqueue,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    snapshot: () => entries,
    retry(id: number) {
      const entry = entries.find(item => item.id === id);
      if (entry?.state.phase === "failed") enqueue(entry);
    },
    remove(id: number) {
      const job = entries.find(item => item.id === id);
      if (!job || (inProgress(job) && job.state.phase !== "queued")) return;
      const dependents = waitingForCreation(job, entries);
      replace(entries.filter(item => item !== job && !dependents.includes(item)));
      void drain();
    },
    reset() {
      active?.abort();
      active = undefined;
      replace([]);
    },
  };
}
