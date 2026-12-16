import { Polar } from "@convex-dev/polar";
import { ConvexError } from "convex/values";
import { api, components } from "../_generated/api";
import type { DataModel } from "../_generated/dataModel";
import { products, type Plan } from "./config";

export const createPolar = () => new Polar<DataModel, Record<Plan, string>>(components.polar, {
  products: products(),
  getUserInfo: async (ctx): Promise<{ userId: string; email: string }> => {
    const user = await ctx.runQuery(api.auth.getCurrentUser, {});
    if (!user?.emailVerified) throw new ConvexError("Connectez-vous avec une adresse vérifiée.");
    return { userId: user._id, email: user.email };
  },
});

export const polar = createPolar();
