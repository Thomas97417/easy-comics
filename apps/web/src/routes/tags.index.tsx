import { convexAction, convexQuery } from "@convex-dev/react-query";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { createFileRoute } from "@tanstack/react-router";
import { TagDirectory } from "@/components/comics/series/tag-directory";
import { tagDirectory, tagTotals } from "@/lib/comic/tag-directory";
import { publicHead } from "@/lib/seo/head";

const metadata = {
  path: "/tags", title: "Collections de BD, mangas et webtoons — Trame",
  description: "Explorez les collections de Trame par genre, thème ou personnage. Découvrez les plus lues des sept derniers jours et le nombre de séries dans chaque collection.",
};

export const Route = createFileRoute("/tags/")({
  loader: async ({ context, preload }) => {
    if (context.unmatchedPath || preload) return [];
    const [usage, views] = await Promise.all([
      tagTotals(cursor => context.queryClient.fetchQuery({
        ...convexQuery(api.comicSeries.tagCounts, { paginationOpts: { cursor, numItems: 256 } }), staleTime: 0,
      })),
      // Convex gère l’heure d’expiration pour tous les visiteurs, y compris en SSR.
      context.queryClient.fetchQuery({ ...convexAction(api.comicTags.popular, {}), staleTime: 0 }),
    ]);
    return tagDirectory(usage, new Map(views.map(({ tag, count }) => [tag, count])));
  },
  head: ({ match }) => publicHead(match, { ...metadata, schema: { "@type": "CollectionPage", name: metadata.title } }),
  component: () => <TagDirectory items={Route.useLoaderData()} />,
});
