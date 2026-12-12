import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvexAuth, useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { loadComicDraft, ComicRequestError, type SavedProject } from "@/lib/comic/cloud";
import type { LocalComicDraft } from "@/lib/comic/storage";
import { ComicStudio } from "./comic-studio";

function StudioMessage({ children }: { children: React.ReactNode }) {
  return <main className="grid min-h-svh place-items-center px-6 text-center"><div className="space-y-4">{children}</div></main>;
}

export function SavedComicStudio({ projectId }: { projectId: string }) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const returnTo = useLocation({ select: (location) => location.href });
  const project = useQuery(api.comicProjects.getMine, isAuthenticated ? { projectId } : "skip");
  if (!isLoading && !isAuthenticated) {
    return (
      <StudioMessage>
        <p>Connectez-vous pour ouvrir vos créations.</p>
        <Link to="/sign-in" search={{ retour: returnTo }} className={buttonVariants()}>Se connecter</Link>
      </StudioMessage>
    );
  }
  if (!project) {
    return project === null ? (
      <StudioMessage>
        <p>Ce projet est introuvable.</p>
        <Link to="/mes-creations" className={buttonVariants()}>Mes créations</Link>
      </StudioMessage>
    ) : <StudioMessage><p role="status">Ouverture du projet…</p></StudioMessage>;
  }
  return <ProjectFile key={`${project._id}:${project.ownerId}`} project={project} />;
}

function ProjectFile({ project }: { project: SavedProject }) {
  const navigate = useNavigate();
  const [draft, setDraft] = useState<LocalComicDraft>();
  const [error, setError] = useState<string>();
  const [retry, setRetry] = useState(0);
  const { _id, draftKey, ownerId, revision } = project;

  useEffect(() => {
    if (draft) return;
    const request = new AbortController();
    setError(undefined);
    loadComicDraft({ _id, revision }, request.signal).then((comic) => {
      if (!request.signal.aborted) {
        setDraft({ comic, draftKey, cloud: { projectId: _id, ownerId, revision, clean: true } });
      }
    }).catch((failure) => {
      if (!request.signal.aborted) {
        setError(failure instanceof ComicRequestError ? failure.message : "Le projet n’a pas pu être ouvert.");
      }
    });
    return () => request.abort();
  }, [_id, draft, draftKey, ownerId, retry, revision]);

  if (!draft) {
    return (
      <StudioMessage>
        <p role={error ? "alert" : "status"}>{error ?? "Chargement des planches…"}</p>
        {error && <Button onClick={() => setRetry((value) => value + 1)}>Réessayer</Button>}
      </StudioMessage>
    );
  }
  return (
    <ComicStudio
      initialDraft={draft}
      storageKey={`cloud:${_id}`}
      openSeparateDraft={(example) => {
        void navigate({ to: "/atelier", search: { brouillon: crypto.randomUUID(), exemple: example || undefined } });
      }}
    />
  );
}
