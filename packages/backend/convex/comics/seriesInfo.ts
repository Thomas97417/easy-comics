import { v } from "convex/values";
import { seriesStatuses } from "../../series-tags";

export const seriesStatus = v.union(...seriesStatuses.map((status) => v.literal(status)));

export const releaseInfo = v.object({
  status: seriesStatus,
  frequency: v.string(),
});

export const illustratedSeries = {
  seriesId: v.optional(v.id("series")), webtoon: v.optional(v.boolean()),
  title: v.string(), description: v.string(), tags: v.array(v.string()), releaseInfo,
  notes: v.optional(v.string()), previousNotes: v.optional(v.string()),
};
