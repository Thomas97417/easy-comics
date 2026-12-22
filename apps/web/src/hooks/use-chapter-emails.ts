import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";
import { optimisticallyUpdateValueInPaginatedQuery, useConvexAuth, useMutation, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { useState } from "react";
import { toast } from "@/components/ui/toast";
import { comicActionMessage } from "@/lib/comic/errors";

export type ChapterEmailPreferences = NonNullable<FunctionReturnType<typeof api.chapterAlerts.preferences>>;

export function useChapterEmails(seriesId?: Id<"series">, known?: ChapterEmailPreferences) {
  const { isAuthenticated } = useConvexAuth();
  const saved = useQuery(api.chapterAlerts.preferences, isAuthenticated && !known ? { seriesId } : "skip");
  const preferences = known ?? saved;
  const setSeries = useMutation(api.chapterAlerts.setSeries).withOptimisticUpdate((store, { seriesId, subscribed }) => {
    const current = store.getQuery(api.chapterAlerts.preferences, { seriesId });
    if (current) store.setQuery(api.chapterAlerts.preferences, { seriesId }, { ...current, subscribed });
    optimisticallyUpdateValueInPaginatedQuery(store, api.chapterAlerts.followedSeries, {}, series =>
      series._id === seriesId ? { ...series, subscribed } : series,
    );
  });
  const setEnabled = useMutation(api.chapterAlerts.setEnabled).withOptimisticUpdate((store, { enabled }) => {
    for (const { args, value } of store.getAllQueries(api.chapterAlerts.preferences)) {
      if (value) store.setQuery(api.chapterAlerts.preferences, args, { ...value, enabled });
    }
  });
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
