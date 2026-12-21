import { Resend } from "@convex-dev/resend";
import { v } from "convex/values";
import { components, internal } from "../_generated/api";
import { internalMutation, internalQuery } from "../_generated/server";
import { authComponent } from "../auth";
import { emailPreference } from "../chapterAlerts";
import { publicationCover, seriesLike } from "../comics/shared";
import { EMAIL_FROM } from "../env";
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
    };
  },
});

// Les liens R2 expirent. Résoudre la miniature publique à l’ouverture du message.
export const cover = internalQuery({
  args: { id: v.string() },
  handler: async (ctx, { id }) => {
    const publicationId = ctx.db.normalizeId("publications", id);
    const publication = publicationId && await ctx.db.get(publicationId);
    if (!publication || publication.isPrivate) return null;
    return publicationCover(ctx, publication, "card");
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
      const [like, preference] = await Promise.all([
        seriesLike(ctx, series._id, userId), emailPreference(ctx, userId),
      ]);
      if (!like?.chapterEmail || like.chapterEmail.since > publication._creationTime ||
        (preference && (!preference.enabled || preference.changedAt > publication._creationTime))) continue;
      const user = await authComponent.getAnyUserById(ctx, userId);
      if (!user?.emailVerified || !user.email) continue;
      const { token } = like.chapterEmail;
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
