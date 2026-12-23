import { convexQuery } from "@convex-dev/react-query";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { createFileRoute } from "@tanstack/react-router";
import { TagDirectory } from "@/components/comics/series/tag-directory";
import { tagDirectory, tagTotals } from "@/lib/comic/tag-directory";
import { publicHead } from "@/lib/seo/head";

const metadata = {
  path: "/tags", title: "Tags de BD, mangas et webtoons — Trame",
  description: "Explorez les séries de Trame par genre, thème ou personnage. Retrouvez les tags les plus lus des sept derniers jours et le nombre de séries par tag.",
};

export const Route = createFileRoute("/tags/")({
  loader: async ({ context }) => {
    if (context.unmatchedPath) return [];
    const read = (query: typeof api.comicTags.weekly | typeof api.comicSeries.tagCounts) =>
      tagTotals(cursor => context.queryClient.fetchQuery({
        ...convexQuery(query, { paginationOpts: { cursor, numItems: 256 } }), staleTime: 30_000,
      }));
    const [usage, views] = await Promise.all([read(api.comicSeries.tagCounts), read(api.comicTags.weekly)]);
    return tagDirectory(usage, views);
  },
  head: ({ match }) => publicHead(match, { ...metadata, schema: { "@type": "CollectionPage", name: metadata.title } }),
  component: () => <TagDirectory items={Route.useLoaderData()} />,
});
