import { v } from "convex/values";
import { seriesStatuses } from "../../series-tags";

export const releaseInfo = v.object({
  status: v.union(...seriesStatuses.map((status) => v.literal(status))),
  frequency: v.string(),
});
