import { ConvexError } from "convex/values";
import { chapterFiles, type Edition } from "../../collection/editions";
import type { Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { authComponent } from "../auth";
import { creatorByUser } from "./creatorProfile";

// Vérifier aussi lors de l’écriture pour éviter une double publication entre deux imports.
export async function planImport(ctx: QueryCtx, ownerId: string, expectedName: string, selected: Edition) {
  const { series, publications } = selected;
  const user = await authComponent.getAnyUserById(ctx, ownerId);
  if (!user || user.name !== expectedName) throw new ConvexError("Le compte ne correspond pas à l’auteur attendu.");
  const creator = await creatorByUser(ctx, ownerId);
  const slugs = [...series.map((s) => s.slug), ...publications.filter((p) => !p.seriesSlug).map((p) => p.slug)];
  const albums = await Promise.all(slugs.map((slug) =>
    ctx.db.query("series").withIndex("by_slug", (q) => q.eq("slug", slug)).unique(),
  ));
  const stories = await Promise.all(publications.map(({ slug }) =>
    ctx.db.query("publications").withIndex("by_slug", (q) => q.eq("slug", slug)).unique(),
  ));
  const seriesIds = new Map<string, Id<"series">>();
  if (!albums.some(Boolean) && !stories.some(Boolean)) return { ...selected, seriesIds };

  const conflict = "Collection incomplète ou déjà attribuée à un autre compte.";
  if (!creator) throw new ConvexError(conflict);
  const bySlug = new Map(albums.map((album) => [album?.slug, album]));
  for (const album of albums) {
    if (!album?.slug || album.ownerId !== ownerId || album.creatorId !== creator._id) throw new ConvexError(conflict);
    seriesIds.set(album.slug, album._id);
  }

  // Sur une collection existante, seules les suites dont le numéro est libre sont ajoutées.
  const pending = publications.filter((expected, index) => {
    const slug = expected.seriesSlug ?? expected.slug;
    const album = bySlug.get(slug);
    if (!album || album.webtoon !== expected.webtoon) throw new ConvexError(conflict);
    const story = stories[index];
    if (story) {
      if (story.creatorId !== creator._id || story.seriesId !== album._id ||
        story.webtoon !== expected.webtoon || story.chapter !== (expected.chapter ?? 1)) {
        throw new ConvexError(conflict);
      }
      return false;
    }
    if (!expected.webtoon || !expected.seriesSlug || album.chapterCount + 1 !== expected.chapter) {
      throw new ConvexError(conflict);
    }
    bySlug.set(slug, { ...album, chapterCount: expected.chapter });
    return true;
  });
  return { series: [], seriesIds, publications: pending, filenames: pending.flatMap(chapterFiles) };
}
