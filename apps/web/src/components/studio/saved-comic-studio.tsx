import { Link } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvexAuth, useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { loadComicDraft, ComicRequestError, type SavedProject } from "@/lib/comic/cloud";
import { findLocalDraft, readDraft, type LocalComicDraft } from "@/lib/comic/storage";
import { ComicStudio } from "./comic-studio";
import { StudioMessage, StudioSignIn } from "./studio-message";

export function SavedComicStudio({ projectId, conversation }: { projectId: string; conversation?: string | null }) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const project = useQuery(api.comicProjects.getMine, isAuthenticated ? { projectId } : "skip");
  if (!isLoading && !isAuthenticated) return <StudioSignIn />;
  if (!project) {
    return project === null ? (
      <StudioMessage>
        <p>Ce projet est introuvable.</p>
        <Link to="/mes-creations" className={buttonVariants()}>Mes créations</Link>
      </StudioMessage>
    ) : <StudioMessage><p role="status">Ouverture du projet…</p></StudioMessage>;
  }
  return <ProjectFile key={`${project._id}:${project.ownerId}`} project={project} conversation={conversation} />;
}

type OpenProject = { draft: LocalComicDraft; storageKey: string };

async function openProject(
  project: SavedProject,
  signal: AbortSignal,
): Promise<OpenProject> {
  const { _id, draftKey, ownerId, revision } = project;
  let storageKey = `cloud:${_id}`;
  const stored = await readDraft(storageKey).catch(() => undefined);
  const savedCopy = stored?.cloud;
  const owned = savedCopy?.projectId === _id && savedCopy.ownerId === ownerId;
  if (stored && owned && !savedCopy.clean) {
    return { storageKey, draft: stored };
  }
  // Un projet enregistré depuis un brouillon conserve ses modifications dans sa clé locale.
  const local = await findLocalDraft(draftKey).catch(() => undefined);
  const localCopy = local?.draft.cloud;
  if (local && localCopy?.projectId === _id && localCopy.ownerId === ownerId) {
    if (!localCopy.clean || localCopy.revision === revision) return local;
    storageKey = local.storageKey;
  } else if (stored && owned && savedCopy.revision === revision) {
    return { storageKey, draft: stored };
  }
  signal.throwIfAborted();
  const comic = await loadComicDraft(project, signal);
  return { storageKey, draft: { comic, draftKey, cloud: { projectId: _id, ownerId, revision, clean: true } } };
}

function ProjectFile({ project, conversation }: { project: SavedProject; conversation?: string | null }) {
  const [opened, setOpened] = useState<OpenProject>();
  const [error, setError] = useState<string>();
  const [retry, setRetry] = useState(0);

  useEffect(() => {
    if (opened) return;
    const request = new AbortController();
    setError(undefined);
    openProject(project, request.signal).then((result) => {
      if (!request.signal.aborted) setOpened(result);
    }).catch((failure) => {
      if (!request.signal.aborted) {
        setError(failure instanceof ComicRequestError ? failure.message : "Le projet n’a pas pu être ouvert.");
      }
    });
    return () => request.abort();
  }, [opened, project, retry]);

  if (!opened) {
    return (
      <StudioMessage>
        <p role={error ? "alert" : "status"}>{error ?? "Chargement des planches…"}</p>
        {error && project.archiveUnavailable && <Link to="/mes-creations" className={buttonVariants()}>Mes créations</Link>}
        {error && !project.archiveUnavailable && <Button onClick={() => setRetry((value) => value + 1)}>Réessayer</Button>}
      </StudioMessage>
    );
  }
  return (
    <ComicStudio
      initialDraft={opened.draft}
      storageKey={opened.storageKey}
      conversation={conversation}
    />
  );
}
