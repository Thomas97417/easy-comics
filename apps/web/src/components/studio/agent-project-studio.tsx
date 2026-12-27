import { Link } from "@tanstack/react-router";
import { useConvexAuth, useQuery } from "convex/react";
import { useEffect, useState } from "react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { buttonVariants } from "@/components/ui/button";
import { findLocalDraft } from "@/lib/comic/storage";
import { ComicStudio } from "./comic-studio";
import { SavedComicStudio } from "./saved-comic-studio";
import { StudioMessage, StudioSignIn } from "./studio-message";

type Props = { draftKey: string; conversation?: string | null };

export function AgentProjectStudio({ draftKey, conversation }: Props) {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const projectId = useQuery(api.comicProjects.getMineByDraft, isAuthenticated ? { draftKey } : "skip");

  if (!isLoading && !isAuthenticated) return <StudioSignIn />;
  if (projectId === undefined) return <StudioMessage><p role="status">Ouverture du projet…</p></StudioMessage>;
  if (projectId) return <SavedComicStudio projectId={projectId} conversation={conversation} />;
  return <LocalProject draftKey={draftKey} conversation={conversation} />;
}

function LocalProject({ draftKey, conversation }: Props) {
  const [local, setLocal] = useState<Awaited<ReturnType<typeof findLocalDraft>> | null>(null);
  useEffect(() => {
    let active = true;
    void findLocalDraft(draftKey).then(
      (draft) => { if (active) setLocal(draft); },
      () => { if (active) setLocal(undefined); },
    );
    return () => { active = false; };
  }, [draftKey]);

  if (local === null) return <StudioMessage><p role="status">Ouverture du brouillon…</p></StudioMessage>;
  if (!local) {
    return (
      <StudioMessage>
        <p>Brouillon introuvable sur cet appareil.</p>
        <Link to="/atelier" className={buttonVariants()}>Ouvrir l’atelier</Link>
      </StudioMessage>
    );
  }
  return <ComicStudio initialDraft={local.draft} storageKey={local.storageKey} conversation={conversation} />;
}
