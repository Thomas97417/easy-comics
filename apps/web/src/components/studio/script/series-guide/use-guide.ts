import { useMutation } from "convex/react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { maxStoryGuideLength, storyGuideName } from "@my-better-t-app/backend/agent/cards";
import { toast } from "@/components/ui/toast";
import { useDraftValue } from "@/hooks/use-draft-value";
import { comicActionMessage } from "@/lib/comic/errors";
import type { ReferencePreview } from "../../agent/reference-preview";
import type { Card } from "../../agent/types";
import { useStory } from "../story-studio";

// Le brouillon survit aux changements d’onglet. Seul le texte enregistré est envoyé.
export type GuideDraft = {
  seriesId?: string;
  id?: Card["_id"];
  original: string;
  value: string;
  saving?: boolean;
  error?: string;
};

export function useGuide({ draftKey, series, guide, busy }: ReferencePreview) {
  const { guideDraft } = useStory();
  const draft = useDraftValue(guideDraft);
  const save = useMutation(api.agent.studio.saveCard);
  const remove = useMutation(api.agent.studio.removeCard);
  const original = guide?.description ?? "";
  const text = draft?.value ?? original;
  const conflict = !!draft && !draft.saving && (draft.original !== original || draft.id !== guide?._id ||
    (draft.seriesId !== undefined && draft.seriesId !== series?.id));
  const disabled = busy || draft?.saving || conflict;
  const limit = Math.max(maxStoryGuideLength, draft?.original.length ?? original.length);

  function change(value: string) {
    if (draft?.saving) return;
    guideDraft.onChange(value === original ? null : {
      ...(draft ?? { id: guide?._id, seriesId: series?.id, original }), value, error: undefined,
    });
  }

  async function commit(deleting = false) {
    if (disabled || (deleting ? !guide : !text.trim() || text === original)) return;
    const pending = { id: guide?._id, seriesId: series?.id, original, value: text, saving: true };
    const scope = { draftKey, seriesId: series?.id, previousText: series ? original : undefined };
    guideDraft.onChange(pending);
    try {
      if (deleting && guide) await remove({ ...scope, id: guide._id });
      else await save({ ...scope, id: guide?._id, kind: "story", name: storyGuideName, description: text });
      guideDraft.onChange(null);
      toast.success(deleting ? "Texte supprimé." : "Texte enregistré.");
    } catch (reason) {
      const error = comicActionMessage(reason, "Impossible de modifier ce texte. Réessayez.");
      guideDraft.onChange({ ...pending, saving: false, error });
      toast.error(error);
    }
  }

  return {
    text, limit, change, conflict, disabled, commit, dirty: original !== text,
    saving: draft?.saving, error: draft?.error, cancel: () => guideDraft.onChange(null),
  };
}
