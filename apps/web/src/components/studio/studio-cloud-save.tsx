import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useConvex, useConvexAuth } from "convex/react";
import { CloudUpload, CopyPlus, LoaderCircle } from "lucide-react";
import { useRef, useState } from "react";
import { Button, buttonVariants } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { ComicRequestError, saveComicDraft } from "@/lib/comic/cloud";
import { coverPage } from "@/lib/comic/webtoon";
import { cacheThumbnail } from "@/lib/comic/thumbnail";
import { cn } from "@/lib/utils";

const saveClass = "h-8 cursor-pointer gap-1.5 rounded-md px-2 font-semibold sm:h-[34px] sm:px-3";

export function StudioCloudSave({ editor, ownerId }: { editor: ComicEditor; ownerId?: string }) {
  const client = useConvex();
  const { isAuthenticated, isLoading } = useConvexAuth();
  const navigate = useNavigate();
  const returnTo = useLocation({ select: (location) => location.href });
  const { savingToCloud: saving, setSavingToCloud: setSaving } = editor;
  const [conflictedDraft, setConflictedDraft] = useState<string>();
  const pending = useRef(false);
  const conflicted = conflictedDraft === editor.draftKey;

  async function save(copy = false) {
    if (pending.current || !editor.ready || !ownerId) return;
    const { comic, draftKey, cloud } = editor;
    pending.current = true;
    setSaving(true);
    try {
      const revision = !copy && cloud?.ownerId === ownerId ? cloud.revision : 0;
      const saved = await saveComicDraft(comic, copy ? crypto.randomUUID() : draftKey, revision);
      void cacheThumbnail(client, saved, coverPage(comic)).catch(() => undefined);
      if (!copy) {
        editor.recordCloudSave(draftKey, comic, {
          projectId: saved._id, ownerId: saved.ownerId, revision: saved.revision,
        });
        setConflictedDraft(undefined);
      }
      toast.add({
        type: "success",
        title: copy ? "Copie enregistrée" : "Projet enregistré",
        description: "Disponible dans Mes créations.",
        actionProps: saved.publicationId ? undefined : {
          children: "Publier",
          onClick: () => void navigate({ to: "/mes-creations", search: { publier: saved._id } }),
        },
      });
    } catch (error) {
      if (!copy && error instanceof ComicRequestError && error.status === 409) setConflictedDraft(draftKey);
      if (error instanceof Error && !(error instanceof TypeError)) toast.error(error.message);
      else toast.error("L’enregistrement a échoué", "Vérifiez votre connexion, puis réessayez.");
    } finally {
      pending.current = false;
      setSaving(false);
    }
  }

  if (!isLoading && !isAuthenticated) {
    return (
      <Link
        to="/sign-in"
        search={{ retour: returnTo }}
        aria-label="Se connecter pour enregistrer"
        title="Se connecter pour enregistrer"
        className={cn(buttonVariants({ variant: "secondary" }), saveClass)}
      >
        <CloudUpload className="size-4" /> <span className="hidden min-[460px]:inline max-md:group-has-data-series/studio-header:hidden">Enregistrer</span>
      </Link>
    );
  }

  return (
    <Button
      type="button"
      variant="secondary"
      aria-label={conflicted ? "Enregistrer une copie" : "Enregistrer dans Mes créations"}
      title={conflicted ? "Enregistrer une copie" : "Enregistrer dans Mes créations"}
      disabled={saving || !editor.ready || isLoading || !ownerId}
      onClick={() => void save(conflicted)}
      className={saveClass}
    >
      {saving ? <LoaderCircle className="size-4 animate-spin" /> : conflicted ? <CopyPlus className="size-4" /> : <CloudUpload className="size-4" />}
      <span className="hidden min-[460px]:inline max-md:group-has-data-series/studio-header:hidden">{conflicted ? "Enregistrer une copie" : "Enregistrer"}</span>
    </Button>
  );
}
