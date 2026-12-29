import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvex, useQuery } from "convex/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import type { ComicEditor } from "./use-comic-editor";
import { comicActionMessage, ComicRequestError, loadComicDraft, saveComicDraft, type SavedProject } from "@/lib/comic/cloud";
import type { Comic } from "@/lib/comic/model";
import { saveLocalBackup } from "@/lib/comic/storage";
import { cacheThumbnail } from "@/lib/comic/thumbnail";
import { coverPage } from "@/lib/comic/webtoon";

export function useStudioSave(editor: ComicEditor, ownerId?: string) {
  const client = useConvex();
  const running = useRef(false);
  const [problem, setProblem] = useState<"conflict" | "failed">();
  const cloud = ownerId && editor.cloud?.ownerId === ownerId ? editor.cloud : undefined;
  const { comic, draftKey, isCloudCurrent, savingToCloud, ready, canReplace } = editor;
  // Un autre onglet peut avoir effectué le premier enregistrement de ce brouillon.
  const conflictId = useQuery(api.comicProjects.getMineByDraft,
    ownerId && !cloud && problem === "conflict" ? { draftKey } : "skip");
  const projectId = cloud?.projectId ?? conflictId;
  const savedProject = useQuery(api.comicProjects.getMine, projectId ? { projectId } : "skip");
  const project = projectId === null ? null : savedProject;
  const latest = useRef({ comic, canReplace, project });
  useLayoutEffect(() => { latest.current = { comic, canReplace, project }; });
  const stale = !!project && !!cloud && project.revision > cloud.revision;
  // La réponse HTTP peut arriver avant la mise à jour de la requête Convex.
  const modified = !isCloudCurrent || (!!project && !!cloud && cloud.revision > project.revision);

  // Un rattachement groupé modifie seulement les métadonnées de l’archive.
  // Ne jamais considérer une version locale modifiée comme synchronisée.
  useEffect(() => {
    if (!cloud || !isCloudCurrent || !project?.targetSeries || comic.targetSeries || running.current ||
        project.revision !== cloud.revision + 1 || project.title !== comic.title ||
        project.archiveRevision === undefined || project.archiveRevision > cloud.revision) return;
    const linked = { ...comic, targetSeries: project.targetSeries };
    editor.attachSeries(linked);
    editor.recordCloudSave(draftKey, linked, { ...cloud, revision: project.revision });
  }, [cloud, project, isCloudCurrent, comic, draftKey, editor]);

  async function commit(mode: "manual" | "auto" | "copy" | "publish" | "replace" | "attach", replacement?: Comic, versionId?: string) {
    if (running.current || !ready || !ownerId) return;
    if (latest.current.comic !== comic) {
      if (replacement) throw new Error("Le brouillon a changé. Réessayez.");
      if (mode !== "auto") toast.error("Le brouillon a changé. Réessayez.");
      return;
    }
    running.current = true;
    editor.setSavingToCloud(true);
    const copy = mode === "copy";
    const key = copy ? crypto.randomUUID() : draftKey;
    async function upload(value: Comic, revision: number, backup = false) {
      if (!copy && !backup && cloud && value === comic && editor.onlyTitleChanged) {
        const saved = await client.mutation(api.comicProjects.rename, {
          projectId: cloud.projectId, revision, title: value.title,
        });
        editor.recordCloudSave(key, value, { ...cloud, revision: saved.revision });
        return saved;
      }
      const saved = backup && versionId && cloud
        ? await client.mutation(api.comicProjects.restore, { projectId: cloud.projectId, revision, versionId })
        : await saveComicDraft(value, key, revision, backup);
      if (!copy) editor.recordCloudSave(key, value, {
        projectId: saved._id, ownerId: saved.ownerId, revision: saved.revision,
      });
      void cacheThumbnail(client, saved, coverPage(value)).catch(() => undefined);
      return saved;
    }
    try {
      let saved: SavedProject | undefined;
      if (mode === "attach" && replacement) {
        saved = await upload(replacement, cloud?.revision ?? 0);
        editor.attachSeries(replacement);
      } else if (copy || !cloud || !isCloudCurrent) saved = await upload(comic, copy ? 0 : cloud?.revision ?? 0);
      if (replacement && mode !== "attach") {
        if (latest.current.comic !== comic || !latest.current.canReplace) throw new Error("Le brouillon a changé. Réessayez.");
        saved = await upload(replacement, saved?.revision ?? cloud!.revision, true);
        if (latest.current.comic !== comic || !latest.current.canReplace) {
          throw new Error("Version enregistrée sur le compte. Les modifications locales ont été conservées.");
        }
        editor.replaceDraft(replacement);
      }
      if (!copy) setProblem(undefined);
      if (mode === "manual" || copy) toast.success(copy ? "Copie enregistrée dans Mes créations." : "Brouillon enregistré sur le compte.");
      return saved;
    } catch (error) {
      const conflict = error instanceof ComicRequestError && error.status === 409;
      if (!copy) setProblem(conflict ? "conflict" : "failed");
      const message = comicActionMessage(error, error instanceof Error && !(error instanceof TypeError)
        ? error.message : "Enregistrement impossible. Vérifiez votre connexion et réessayez.");
      if (replacement) throw new Error(message);
      toast.error(message);
    } finally {
      running.current = false;
      editor.setSavingToCloud(false);
    }
  }

  async function refresh(preview?: Comic) {
    if (!project || running.current || !canReplace || (!isCloudCurrent && !preview)) return;
    running.current = true;
    editor.setSavingToCloud(true);
    try {
      const current = preview ?? await loadComicDraft(project);
      if (!isCloudCurrent) await saveLocalBackup(comic);
      if (latest.current.comic !== comic || !latest.current.canReplace) {
        toast.error("Des modifications locales ont été conservées.");
        return;
      }
      if (latest.current.project?._id !== project._id || latest.current.project.revision !== project.revision) {
        toast.error("Le brouillon du compte a changé. Vérifiez la nouvelle version.");
        return;
      }
      editor.replaceDraft(current);
      editor.recordCloudSave(draftKey, current, {
        projectId: project._id, ownerId: project.ownerId, revision: project.revision,
      });
      setProblem(undefined);
      toast.success("Dernier brouillon du compte chargé.");
    } catch (error) {
      toast.error(comicActionMessage(error, isCloudCurrent
        ? "Impossible de charger le brouillon. Réessayez."
        : "Impossible de sauvegarder vos modifications sur cet appareil. Le brouillon local est conservé."));
    } finally {
      running.current = false;
      editor.setSavingToCloud(false);
    }
  }

  // Seul le premier enregistrement est explicite. Après une erreur, laisser
  // l’auteur décider de la reprise au lieu de renvoyer en boucle une archive.
  useEffect(() => {
    if (!cloud || stale || !ready || isCloudCurrent || savingToCloud || problem || editor.incoming) return;
    const timer = window.setTimeout(() => void commit("auto"), 8000);
    return () => window.clearTimeout(timer);
  }, [cloud, stale, ready, comic, isCloudCurrent, savingToCloud, problem, editor.incoming]);

  async function replace(value: Comic, versionId?: string) {
    if (!editor.canReplace || running.current) throw new Error("Terminez l’opération en cours avant de remplacer le brouillon.");
    if (ownerId && cloud) {
      if (!await commit("replace", value, versionId)) throw new Error("Le brouillon n’a pas pu être remplacé.");
    } else {
      await saveLocalBackup(comic);
      if (latest.current.comic !== comic || !latest.current.canReplace) throw new Error("Le brouillon a changé. Réessayez.");
      editor.replaceDraft(value);
    }
  }

  async function attach(seriesId: string, saveOnAccount: boolean) {
    const current = latest.current.project;
    if (!ownerId || running.current || !ready || latest.current.comic !== comic || comic.targetSeries ||
      current?.seriesId || current?.targetSeries || current?.publicationId || current?.scheduledAt ||
      (editor.cloud && (!cloud || !current || current.revision > cloud.revision))) {
      throw new Error("Le projet a changé. Vérifie le brouillon avant de le rattacher.");
    }
    const linked = { ...comic, targetSeries: seriesId };
    if (!cloud && !saveOnAccount) editor.attachSeries(linked);
    else if (!await commit("attach", linked)) throw new Error("Enregistrement en cours. Réessaie dans un instant.");
  }

  return { cloud, project, modified, stale, refresh, commit, replace, attach, problem };
}
export type StudioSave = ReturnType<typeof useStudioSave>;
