import { convexQuery } from "@convex-dev/react-query";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { createFileRoute, notFound, redirect } from "@tanstack/react-router";
import { ComicMissing } from "@/components/comics/comic-layout";

// Conserver les liens partagés avant que les exemples rejoignent le catalogue.
export const Route = createFileRoute("/webtoons/$slug")({
  loader: async ({ context, params }) => {
    const publication = await context.queryClient.ensureQueryData(
      convexQuery(api.comicPublications.get, { publicationId: params.slug }),
    );
    if (!publication?.webtoon) throw notFound();
    throw redirect({
      to: "/publications/$publicationId", params: { publicationId: publication._id }, replace: true,
    });
  },
  notFoundComponent: () => <ComicMissing title="Webtoon introuvable" />,
});
