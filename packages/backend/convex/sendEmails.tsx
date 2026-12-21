"use node";

import { v } from "convex/values";

import { renderAuthEmail } from "../emails/auth-email";
import { renderChapterEmail } from "../emails/chapter-email";
import { internal } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { SITE_URL } from "./env";

const emailArgs = { from: v.string(), to: v.string(), url: v.string() };

export const sendResetPasswordEmail = internalAction({
  args: emailArgs,
  handler: async (ctx, { from, to, url }) => {
    const email = await renderAuthEmail("reset", url, SITE_URL);
    await ctx.runMutation(internal.mail.outbox.enqueueAuth, { from, to, ...email });
  },
});

export const sendVerificationEmail = internalAction({
  args: { ...emailArgs, token: v.string() },
  handler: async (ctx, { from, to, url }) => {
    const email = await renderAuthEmail("verify", url, SITE_URL);
    await ctx.runMutation(internal.mail.outbox.enqueueAuth, { from, to, ...email });
  },
});

export const sendChapterBatch = internalAction({
  args: {
    publicationId: v.id("publications"), alerts: v.array(v.id("comicNotifications")), deferred: v.optional(v.boolean()),
  },
  handler: async (ctx, args): Promise<void> => {
    const { publicationId, alerts, deferred } = args;
    const chapter = await ctx.runQuery(internal.mail.outbox.chapter, { publicationId });
    if (!chapter) return;
    // Un seul rendu par lot. Le marqueur aléatoire ne peut pas provenir du texte de l’auteur.
    const marker = crypto.randomUUID();
    const email = await renderChapterEmail(chapter, SITE_URL, process.env.CONVEX_SITE_URL!, marker);
    // Garder de petites transactions pour libérer le compteur entre deux lots.
    const size = 16;
    for (let start = 0; start < alerts.length; start += size) {
      await ctx.runMutation(internal.mail.outbox.enqueueChapter, {
        publicationId, alerts: alerts.slice(start, start + size), deferred, ...email, marker,
      });
    }
  },
});
