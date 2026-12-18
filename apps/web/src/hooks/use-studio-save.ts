import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvex, useQuery } from "convex/react";
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "@/components/ui/toast";
import type { ComicEditor } from "./use-comic-editor";
import { comicActionMessage, ComicRequestError, loadComicDraft, saveComicDraft, type SavedProject } from "@/lib/comic/cloud";
import type { Comic } from "@/lib/comic/model";
import { draftStorageKey, writeDraft } from "@/lib/comic/storage";
import { cacheThumbnail } from "@/lib/comic/thumbnail";
import { coverPage } from "@/lib/comic/webtoon";

export function useStudioSave(editor: ComicEditor, ownerId?: string) {
  const client = useConvex();
  const running = useRef(false);
  const latest = useRef(editor);
  useLayoutEffect(() => { latest.current = editor; });
  const [problem, setProblem] = useState<"conflict" | "failed">();
  const cloud = ownerId && editor.cloud?.ownerId === ownerId ? editor.cloud : undefined;
  const project = useQuery(api.comicProjects.getMine, cloud ? { projectId: cloud.projectId } : "skip");
  const stale = !!project && !!cloud && project.revision > cloud.revision;
  const { comic, draftKey, isCloudCurrent, savingToCloud, ready } = editor;
  // La réponse HTTP peut arriver avant la mise à jour de la requête Convex.
  const modified = !isCloudCurrent || (!!project && !!cloud && cloud.revision > project.revision);

  async function commit(mode: "manual" | "auto" | "copy" | "publish" | "replace", replacement?: Comic, versionId?: string) {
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
      if (copy || !cloud || !isCloudCurrent) saved = await upload(comic, copy ? 0 : cloud?.revision ?? 0);
      if (replacement) {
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

  async function refresh() {
    if (!project || running.current || !editor.canReplace || !isCloudCurrent) return;
    running.current = true;
    editor.setSavingToCloud(true);
    try {
      const current = await loadComicDraft(project);
      if (latest.current.comic !== comic || !latest.current.canReplace) {
        toast.error("Des modifications locales ont été conservées.");
        return;
      }
      editor.replaceDraft(current);
      editor.recordCloudSave(draftKey, current, {
        projectId: project._id, ownerId: project.ownerId, revision: project.revision,
      });
      setProblem(undefined);
      toast.success("Dernier brouillon du compte chargé.");
    } catch (error) {
      toast.error(comicActionMessage(error, "Impossible de charger le brouillon. Réessayez."));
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
      const key = crypto.randomUUID();
      await writeDraft(draftStorageKey(key), { draftKey: key, comic: { ...comic, title: `${comic.title.slice(0, 100)} · Sauvegarde` } });
      if (latest.current.comic !== comic || !latest.current.canReplace) throw new Error("Le brouillon a changé. Réessayez.");
      editor.replaceDraft(value);
    }
  }

  return { cloud, project, modified, stale, refresh, commit, replace, problem };
}
export type StudioSave = ReturnType<typeof useStudioSave>;
