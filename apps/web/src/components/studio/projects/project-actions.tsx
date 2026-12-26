import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvex } from "convex/react";
import { useContext, useState } from "react";
import { createPortal } from "react-dom";
import { PublishDialog } from "@/components/comics/creations/publish-dialog";
import { VersionHistory } from "@/components/comics/creations/version-history";
import { toast } from "@/components/ui/toast";
import { CorrectionDialog } from "../correction-dialog";
import { ImportEpisodeDialog } from "../import-episode-dialog";
import type { MenuActions } from "./project-menu-items";
import { ProjectNavigation } from "./project-navigation";
import { ProjectTabContext } from "./project-tab";
import { StudioProjectMenu } from "./studio-project-menu";

type Props = Pick<MenuActions, "editor" | "save" | "openDialog" | "conversations"> & {
  startChat: () => void;
};

export function ProjectActions({ editor, save, openDialog, startChat, conversations }: Props) {
  const [preparing, setPreparing] = useState(false);
  const tab = useContext(ProjectTabContext);
  const tools = useContext(ProjectNavigation)?.tools;
  const client = useConvex();
  const { cloud, project, stale } = save;
  const [history, setHistory] = useState(false);
  const [publication, setPublication] = useState<NonNullable<typeof project>>();

  async function publish() {
    if (preparing) return;
    if (project?.scheduledAt) return setPublication(project);
    setPreparing(true);
    try {
      const saved = cloud && editor.isCloudCurrent ? cloud : await save.commit("publish");
      if (!saved) return;
      const projectId = "projectId" in saved ? saved.projectId : saved._id;
      // Après l’envoi HTTP, l’abonnement de l’atelier peut encore refléter la révision précédente.
      const confirmed = await client.query(api.comicProjects.getMine, { projectId, revision: saved.revision });
      if (!confirmed || confirmed.revision !== saved.revision) {
        toast.error("Le brouillon a changé sur le compte. Rouvrez le projet pour vérifier la version à publier.");
        return;
      }
      setPublication(confirmed);
    } catch {
      toast.error("Impossible de préparer la publication. Réessayez.");
    } finally {
      setPreparing(false);
    }
  }

  // Le menu suit la ligne active. Les fenêtres restent montées quand le tiroir mobile se referme.
  return (
    <>
      {tab?.active && tools && createPortal(
        <StudioProjectMenu editor={editor} save={save} tools={tools} startChat={startChat} conversations={conversations}
          preparing={preparing} openDialog={openDialog} onHistory={() => setHistory(true)} onPublish={() => void publish()} />,
        tools.target,
      )}
      {history && project && <VersionHistory project={project} draft={editor.comic} modified={!editor.isCloudCurrent || stale}
        replace={save.replace} onClose={() => setHistory(false)} />}
      {publication && <PublishDialog project={publication} studio onClose={() => setPublication(undefined)} />}
      {tab?.correction && tab.correction.targetId === cloud?.projectId && editor.ready &&
        <CorrectionDialog editor={editor} save={save} source={tab.correction.source} onClose={() => tab.setCorrection()} />}
      {editor.incoming && <ImportEpisodeDialog editor={editor} save={save} seriesId={project?.seriesId ?? editor.comic.targetSeries} />}
    </>
  );
}
