import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { useState } from "react";
import { toast } from "@/components/ui/toast";
import { comicActionMessage } from "@/lib/comic/errors";

export function useChapterEmails(seriesId?: Id<"series">) {
  const { isAuthenticated } = useConvexAuth();
  const preferences = useQuery(api.chapterAlerts.preferences, isAuthenticated ? { seriesId } : "skip");
  const setSeries = useMutation(api.chapterAlerts.setSeries).withOptimisticUpdate((store, { seriesId, subscribed }) => {
    const current = store.getQuery(api.chapterAlerts.preferences, { seriesId });
    if (current) store.setQuery(api.chapterAlerts.preferences, { seriesId }, { ...current, subscribed });
  });
  const setEnabled = useMutation(api.chapterAlerts.setEnabled);
  const [saving, setSaving] = useState(false);

  async function change(checked: boolean) {
    if (!preferences || saving) return;
    setSaving(true);
    try {
      if (seriesId) await setSeries({ seriesId, subscribed: checked });
      else await setEnabled({ enabled: checked });
    } catch (error) {
      toast.error(comicActionMessage(error, "Impossible de modifier les alertes. Réessayez."));
    } finally {
      setSaving(false);
    }
  }

  return { preferences, disabled: !preferences || saving, change };
}
