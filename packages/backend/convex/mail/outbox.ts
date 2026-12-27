import { Resend } from "@convex-dev/resend";
import { v } from "convex/values";
import { components, internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { internalMutation, internalQuery, type QueryCtx } from "../_generated/server";
import { authComponent } from "../auth";
import { emailPreference } from "../chapterAlerts";
import { coverSource, seriesFollow } from "../comics/shared";
import { chapterSuppliesCover } from "../comics/visibility";
import { EMAIL_FROM } from "../env";
import { storedUrl } from "../files/storage";
import { alertBudget, countEmails, dayMs } from "./quota";

export const resend = new Resend(components.resend, { testMode: false });
const content = { subject: v.string(), html: v.string(), text: v.string() };

export const enqueueAuth = internalMutation({
  args: { ...content, from: v.string(), to: v.string() },
  handler: async (ctx, email) => {
    await resend.sendEmail(ctx, email);
    await countEmails(ctx, 1);
  },
});

// La fiche peut utiliser un chapitre de remplacement. Le mail ne doit jamais dévoiler la nouvelle planche.
async function mailCover(ctx: QueryCtx, series: Doc<"series">, chapter: Doc<"publications">) {
  if (!series.cover || series.coverIsPrivate || chapterSuppliesCover(series, chapter)) return null;
  const id = coverSource(series, "card");
  if (!id || id === chapter.cardThumbnail) return null;
  const file = await ctx.db.get(id);
  return file?.pending ? null : file;
}

export const chapter = internalQuery({
  args: { publicationId: v.id("publications") },
  handler: async (ctx, { publicationId }) => {
    const publication = await ctx.db.get(publicationId);
    if (!publication?.seriesId || !publication.chapter || publication.isPrivate) return null;
    const [series, creator] = await Promise.all([ctx.db.get(publication.seriesId), ctx.db.get(publication.creatorId)]);
    if (!series || !creator) return null;
    return {
      publicationId, title: publication.title, chapter: publication.chapter,
      seriesTitle: series.title, creator: creator.name,
      hasSeriesCover: !!(await mailCover(ctx, series, publication)),
    };
  },
});

// Les liens R2 expirent. Revérifier la couverture de série à l’ouverture, même pour les anciens mails.
export const cover = internalQuery({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const publicationId = ctx.db.normalizeId("publications", id);
    const publication = publicationId && await ctx.db.get(publicationId);
    if (!publication?.seriesId || publication.isPrivate) return null;
    const series = await ctx.db.get(publication.seriesId);
    return series ? storedUrl(await mailCover(ctx, series, publication), true) : null;
  },
});

export const enqueueChapter = internalMutation({
  args: {
    ...content, marker: v.string(), publicationId: v.id("publications"),
    alerts: v.array(v.id("comicNotifications")), deferred: v.optional(v.boolean()),
  },
  handler: async (ctx, { publicationId, alerts, deferred, subject, html, text, marker }): Promise<void> => {
    const publication = await ctx.db.get(publicationId);
    if (!publication?.seriesId || publication.isPrivate || Date.now() - publication._creationTime > dayMs) return;
    const series = await ctx.db.get(publication.seriesId);
    if (!series) return;
    const budget = await alertBudget(ctx);
    let queued = 0;
    for (const [index, id] of alerts.entries()) {
      if (queued >= budget) {
        // Une seule reprise au prochain jour UTC, sans accumuler d’anciennes sorties.
        if (!deferred) {
          const nextDay = (Math.floor(Date.now() / dayMs) + 1) * dayMs;
          await ctx.scheduler.runAt(nextDay + 60_000, internal.sendEmails.sendChapterBatch, {
            publicationId, alerts: alerts.slice(index), deferred: true,
          });
        }
        break;
      }
      const notice = await ctx.db.get(id);
      if (!notice || !("publicationId" in notice) || notice.publicationId !== publicationId || notice.emailQueued) continue;
      const userId = notice.recipientId;
      if (userId === series.ownerId) continue;
      const [follow, preference] = await Promise.all([
        seriesFollow(ctx, series._id, userId), emailPreference(ctx, userId),
      ]);
      if (!follow?.chapterEmail || follow.chapterEmail.since > publication._creationTime ||
        (preference && (!preference.enabled || preference.changedAt > publication._creationTime))) continue;
      const user = await authComponent.getAnyUserById(ctx, userId);
      if (!user?.emailVerified || !user.email) continue;
      const { token } = follow.chapterEmail;
      const unsubscribe = new URL(`/email/unsubscribe?token=${token}`, process.env.CONVEX_SITE_URL);
      await resend.sendEmail(ctx, {
        from: EMAIL_FROM, to: user.email, subject,
        html: html.replaceAll(marker, token), text: text.replaceAll(marker, token),
        headers: [
          { name: "List-Unsubscribe", value: `<${unsubscribe.href}>` },
          { name: "List-Unsubscribe-Post", value: "List-Unsubscribe=One-Click" },
        ],
      });
      await ctx.db.patch(id, { emailQueued: true });
      queued++;
    }
    // L’enregistrement, la réservation du quota et la mise en file sont atomiques.
    await countEmails(ctx, queued);
  },
});
