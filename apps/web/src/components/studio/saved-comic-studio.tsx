import { Link, useNavigate } from "@tanstack/react-router";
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
  { _id, draftKey, ownerId, revision }: SavedProject,
  signal: AbortSignal,
  fromConversation: boolean,
): Promise<OpenProject> {
  const storageKey = `cloud:${_id}`;
  if (fromConversation) {
    const stored = await readDraft(storageKey).catch(() => undefined);
    const savedCopy = stored?.cloud;
    if (savedCopy?.projectId !== _id || savedCopy.ownerId !== ownerId || savedCopy.clean) {
      const local = await findLocalDraft(draftKey).catch(() => undefined);
      const localCopy = local?.draft.cloud;
      if (local && localCopy?.projectId === _id && localCopy.ownerId === ownerId && !localCopy.clean) return local;
    }
  }
  signal.throwIfAborted();
  const comic = await loadComicDraft({ _id, revision }, signal);
  return { storageKey, draft: { comic, draftKey, cloud: { projectId: _id, ownerId, revision, clean: true } } };
}

function ProjectFile({ project, conversation }: { project: SavedProject; conversation?: string | null }) {
  const navigate = useNavigate();
  const [opened, setOpened] = useState<OpenProject>();
  const [error, setError] = useState<string>();
  const [retry, setRetry] = useState(0);
  const fromConversation = conversation !== undefined;

  useEffect(() => {
    if (opened) return;
    const request = new AbortController();
    setError(undefined);
    openProject(project, request.signal, fromConversation).then((result) => {
      if (!request.signal.aborted) setOpened(result);
    }).catch((failure) => {
      if (!request.signal.aborted) {
        setError(failure instanceof ComicRequestError ? failure.message : "Le projet n’a pas pu être ouvert.");
      }
    });
    return () => request.abort();
  }, [fromConversation, opened, project, retry]);

  if (!opened) {
    return (
      <StudioMessage>
        <p role={error ? "alert" : "status"}>{error ?? "Chargement des planches…"}</p>
        {error && <Button onClick={() => setRetry((value) => value + 1)}>Réessayer</Button>}
      </StudioMessage>
    );
  }
  return (
    <ComicStudio
      initialDraft={opened.draft}
      storageKey={opened.storageKey}
      conversation={conversation}
      openSeparateDraft={(example, webtoon) => {
        void navigate({ to: "/atelier", search: { brouillon: crypto.randomUUID(), exemple: example || undefined, webtoon: webtoon || undefined } });
      }}
    />
  );
}
