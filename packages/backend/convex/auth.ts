import { createClient, type AuthFunctions, type GenericCtx } from "@convex-dev/better-auth";
import { convex } from "@convex-dev/better-auth/plugins";
import { requireActionCtx } from "@convex-dev/better-auth/utils";
import { betterAuth } from "better-auth";
import { APIError, createAuthMiddleware } from "better-auth/api";
import { makeSignature } from "better-auth/crypto";

import { closureSelection } from "../account-closure";
import { rateLimitNotice } from "../rate-limit";
import type { DataModel } from "./_generated/dataModel";

import { components, internal } from "./_generated/api";
import { query } from "./_generated/server";
import authConfig from "./auth.config";
import { scheduleClosure } from "./comics/closureChoices";
import { removeAvatar, syncAvatar } from "./comics/avatarSync";
import { creatorByUser, syncCreatorProfile } from "./comics/creatorProfile";
import { isLimitedAuthPath, rateLimiter } from "./rateLimits";
import {
  SITE_URL,
  EMAIL_FROM,
  GITHUB_CLIENT_ID,
  GITHUB_CLIENT_SECRET,
  GOOGLE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET,
  BETTER_AUTH_URL,
} from "./env";

const authFunctions: AuthFunctions = internal.auth;
export const authComponent = createClient<DataModel>(components.betterAuth, {
  authFunctions,
  triggers: {
    user: {
      onUpdate: syncCreatorProfile,
      onDelete: async (ctx, user) => {
        await ctx.scheduler.runAfter(0, internal.comicReading.removeUser, { userId: user._id });
        await ctx.scheduler.runAfter(0, internal.chapterAlerts.removeUser, { userId: user._id });
        await ctx.scheduler.runAfter(0, internal.comicInteractions.removeUser, { userId: user._id });
        await scheduleClosure(ctx, user._id);
        const creator = await creatorByUser(ctx, user._id);
        if (creator) await syncAvatar(ctx, creator, null);
        await removeAvatar(ctx, user._id, user.image);
      },
    },
  },
});

export const { onUpdate, onDelete } = authComponent.triggersApi();

function limitAuthRequests(ctx: GenericCtx<DataModel>) {
  return createAuthMiddleware(async ({ path, body, context }) => {
    if (!isLimitedAuthPath(path) || typeof body?.email !== "string") return;

    // Même traitement avant toute recherche de compte, sans stocker l’adresse en clair.
    const key = await makeSignature(`rate-limit:${body.email.trim().toLowerCase()}`, context.secret);
    const result = await rateLimiter.limit(requireActionCtx(ctx), path, { key });
    if (!result.ok) {
      const { seconds, message } = rateLimitNotice(result.retryAfter);
      throw new APIError("TOO_MANY_REQUESTS", { code: "RATE_LIMITED", message }, { "Retry-After": String(seconds) });
    }
  });
}

function createAuth(ctx: GenericCtx<DataModel>) {
  return betterAuth({
    baseURL: BETTER_AUTH_URL,
    trustedOrigins: [SITE_URL],
    database: authComponent.adapter(ctx),
    hooks: { before: limitAuthRequests(ctx) },
    emailAndPassword: {
      enabled: true,
      requireEmailVerification: true,
      revokeSessionsOnPasswordReset: true,
      sendResetPassword: async ({ user, url }) => {
        const actionCtx = requireActionCtx(ctx);
        await actionCtx.runAction(internal.sendEmails.sendResetPasswordEmail, {
          from: EMAIL_FROM,
          to: user.email,
          url,
        });
      },
    },
    emailVerification: {
      sendVerificationEmail: async ({ user, url, token }) => {
        const actionCtx = requireActionCtx(ctx);
        await actionCtx.runAction(internal.sendEmails.sendVerificationEmail, {
          from: EMAIL_FROM,
          to: user.email,
          url,
          token,
        });
      },
    },
    user: {
      changeEmail: {
        enabled: true,
        updateEmailWithoutVerification: true,
      },
      deleteUser: {
        enabled: true,
        beforeDelete: async (user, request) => {
          const choice = closureSelection(request);
          if (!choice) throw new APIError("BAD_REQUEST", { message: "Choix de fermeture invalide." });
          await requireActionCtx(ctx).runMutation(internal.comicCreations.prepareClosure, { userId: user.id, ...choice });
        },
        afterDelete: async (user) => {
          await requireActionCtx(ctx).runMutation(internal.agent.keys.removeUser, { ownerId: user.id });
        },
      },
    },
    socialProviders: {
      github: {
        clientId: GITHUB_CLIENT_ID,
        clientSecret: GITHUB_CLIENT_SECRET,
      },
      google: {
        prompt: "select_account",
        clientId: GOOGLE_CLIENT_ID,
        clientSecret: GOOGLE_CLIENT_SECRET,
      },
    },
    plugins: [
      convex({
        authConfig,
        jwksRotateOnTokenGenerationError: true,
      }),
    ],
  });
}

export { createAuth };

export const getCurrentUser = query({
  args: {},
  handler: async (ctx) => {
    return await authComponent.safeGetAuthUser(ctx);
  },
});
