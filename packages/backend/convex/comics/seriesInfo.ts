import { v } from "convex/values";
import { seriesStatuses } from "../../series-tags";

export const seriesStatus = v.union(...seriesStatuses.map((status) => v.literal(status)));

export const releaseInfo = v.object({
  status: seriesStatus,
  frequency: v.string(),
});
