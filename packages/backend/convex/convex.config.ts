import betterAuth from "@convex-dev/better-auth/convex.config";
import polar from "@convex-dev/polar/convex.config.js";
import rateLimiter from "@convex-dev/rate-limiter/convex.config.js";
import resend from "@convex-dev/resend/convex.config.js";
import r2 from "@convex-dev/r2/convex.config.js";
import { defineApp } from "convex/server";
import { v } from "convex/values";

const app = defineApp({
  env: {
    POLAR_ORGANIZATION_TOKEN: v.optional(v.string()),
    POLAR_SERVER: v.optional(v.union(v.literal("sandbox"), v.literal("production"))),
  },
});
app.use(polar, {
  env: {
    POLAR_ORGANIZATION_TOKEN: app.env.POLAR_ORGANIZATION_TOKEN,
    POLAR_SERVER: app.env.POLAR_SERVER,
  },
});
app.use(betterAuth);
app.use(rateLimiter);
app.use(resend);
app.use(r2);

export default app;
