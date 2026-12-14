"use node";

import { Resend } from "@convex-dev/resend";
import { v } from "convex/values";

import { renderAuthEmail } from "../emails/auth-email";
import { components } from "./_generated/api";
import { internalAction } from "./_generated/server";
import { SITE_URL } from "./env";

export const resend: Resend = new Resend(components.resend, { testMode: false });

const emailArgs = { from: v.string(), to: v.string(), url: v.string() };

export const sendResetPasswordEmail = internalAction({
  args: emailArgs,
  handler: async (ctx, { from, to, url }) => {
    const email = await renderAuthEmail("reset", url, SITE_URL);
    await resend.sendEmail(ctx, { from, to, ...email });
  },
});

export const sendVerificationEmail = internalAction({
  args: { ...emailArgs, token: v.string() },
  handler: async (ctx, { from, to, url }) => {
    const email = await renderAuthEmail("verify", url, SITE_URL);
    await resend.sendEmail(ctx, { from, to, ...email });
  },
});
