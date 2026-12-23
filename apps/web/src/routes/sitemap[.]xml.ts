import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { env } from "@my-better-t-app/env/web";
import { createFileRoute } from "@tanstack/react-router";
import { ConvexHttpClient } from "convex/browser";
import { tagTotals } from "@/lib/comic/tag-directory";
import { sitemapPaths, sitemapXml } from "@/lib/seo/sitemap";

// Partager la lecture entre les requêtes simultanées, sans mémoriser le domaine demandé.
let cache: { paths: Promise<string[]>; expires: number } | undefined;

function publicPaths() {
  if (cache && cache.expires > Date.now()) return cache.paths;
  const client = new ConvexHttpClient(env.VITE_CONVEX_URL);
  const paths = tagTotals(cursor => client.query(api.comicSeries.tagCounts, { paginationOpts: { cursor, numItems: 256 } }))
    .then(tags => sitemapPaths(cursor => client.query(api.comicPublications.sitemap, { cursor }), tags.keys()));
  cache = { paths, expires: Date.now() + 60_000 };
  paths.catch(() => {
    if (cache?.paths === paths) cache = undefined;
  });
  return paths;
}

export const Route = createFileRoute("/sitemap.xml")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const url = new URL(request.url);
        const origin = env.VITE_SITE_URL ?? url.origin;
        try {
          const xml = sitemapXml(origin, await publicPaths(), url.searchParams.get("part"));
          if (!xml) return new Response(null, { status: 404 });
          return new Response(xml, {
            headers: {
              "Content-Type": "application/xml; charset=utf-8",
              "Cache-Control": "public, max-age=60, s-maxage=240",
            },
          });
        } catch (error) {
          console.error("Sitemap indisponible", error);
          return new Response(null, { status: 503, headers: { "Retry-After": "60", "Cache-Control": "no-store" } });
        }
      },
    },
  },
});
