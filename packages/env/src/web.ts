import { createEnv } from "@t3-oss/env-core";
import { z } from "zod";

export const env = createEnv({
  clientPrefix: "VITE_",
  client: {
    VITE_CONVEX_URL: z.url(),
    VITE_CONVEX_SITE_URL: z.url(),
    VITE_SITE_URL: z.url({ protocol: /^https?$/ })
      .refine((value) => {
        const url = new URL(value);
        return !url.username && !url.password && url.href === url.origin + "/";
      }, "Indiquez uniquement l’origine publique de Trame.")
      .transform((value) => new URL(value).origin)
      .optional(),
  },
  runtimeEnv: (import.meta as any).env,
  emptyStringAsUndefined: true,
});
