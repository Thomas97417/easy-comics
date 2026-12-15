import { env } from "@my-better-t-app/env/web";
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/robots.txt")({
  server: {
    handlers: {
      GET: ({ request }) => {
        const origin = env.VITE_SITE_URL ?? new URL(request.url).origin;
        const rules = ["User-agent: *", "Disallow: /api/auth/", "Disallow: /_server/", "", `Sitemap: ${origin}/sitemap.xml`, ""];
        return new Response(rules.join("\n"), {
          headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600" },
        });
      },
    },
  },
});
