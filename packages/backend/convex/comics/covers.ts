import { deleteFile } from "../files/storage";
import type { FileId } from "../files/model";
import { organize } from "../files/organize";
import { folders } from "../files/paths";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { releaseThumbnails, scheduleThumbnail } from "./thumbnails";
import { publicSeriesChapters } from "./visibility";

export async function replaceCover(ctx: MutationCtx, series: Doc<"series">, custom?: FileId) {
  const first = custom ? null : await publicSeriesChapters(ctx, series._id).first();
  const cover = custom ?? first?.cover ?? first?.pages[0];
  if (custom) await organize(ctx, custom, folders.series(series._id));
  await ctx.db.patch(series._id, {
    cover, customCover: custom ? true : undefined, coverIsPrivate: undefined,
    cardThumbnail: first?.cardThumbnail, searchThumbnail: first?.searchThumbnail,
  });
  await releaseThumbnails(ctx, [series]);
  // Les couvertures automatiques appartiennent au chapitre et à son historique.
  if (series.customCover && series.cover && series.cover !== cover) await deleteFile(ctx, series.cover);
  if (cover && (!first?.cardThumbnail || !first.searchThumbnail)) await scheduleThumbnail(ctx, series._id, cover);
}
