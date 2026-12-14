import { query } from "./_generated/server";
import { authComponent } from "./auth";

export const countMine = query({
  args: {},
  handler: async (ctx) => {
    const user = await authComponent.safeGetAuthUser(ctx);
    if (!user) return null;

    const [projects, series] = await Promise.all([
      ctx.db.query("comicProjects")
        .withIndex("by_owner_and_update", (q) => q.eq("ownerId", user._id))
        .collect(),
      ctx.db.query("series")
        .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
        .collect(),
    ]);
    const published = projects.filter((project) => project.publicationId && !project.publicationIsPrivate).length;

    return {
      projects: { all: projects.length, public: published, private: projects.length - published },
      series: series.length,
    };
  },
});
