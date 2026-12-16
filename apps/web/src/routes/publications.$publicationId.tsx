import { convexQuery } from "@convex-dev/react-query";
import { useSuspenseQuery } from "@tanstack/react-query";
import { useLayoutEffect } from "react";
import { createFileRoute, notFound } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { ComicMissing } from "@/components/comics/comic-layout";
import { ComicReader } from "@/components/comics/reader/comic-reader";
import { PublicationDetails } from "@/components/comics/reader/publication-details";
import SiteFooter from "@/components/site-footer";
import { chapterMetadata } from "@/lib/seo/catalog";
import { publicHead } from "@/lib/seo/head";

const publicationQuery = (publicationId: string) => convexQuery(api.comicPublications.get, { publicationId });

export const Route = createFileRoute("/publications/$publicationId")({
  loader: async ({ context, params }) => {
    if (context.unmatchedPath) return;
    const story = await context.queryClient.ensureQueryData(publicationQuery(params.publicationId));
    if (!story) throw notFound();
    return chapterMetadata(context.siteOrigin, story);
  },
  head: ({ match, loaderData }) => loaderData
    ? publicHead(match, loaderData)
    : { meta: [{ title: "Chapitre introuvable — Trame" }] },
  notFoundComponent: () => <ComicMissing title="Chapitre introuvable" />,
  component: PublicationPage,
});

function PublicationPage() {
  const { publicationId } = Route.useParams();
  const { data: publication } = useSuspenseQuery(publicationQuery(publicationId));
  // La position dans la bande est restaurée par le lecteur. Le défilement
  // extérieur du catalogue ne doit pas laisser les commentaires au premier plan.
  useLayoutEffect(() => {
    if (!window.location.hash && window.scrollY) window.scrollTo({ top: 0, behavior: "instant" });
  }, [publicationId]);
  if (!publication) return <><ComicMissing title="Chapitre introuvable" /><SiteFooter /></>;
  const details = <PublicationDetails key={publication._id} publication={publication} />;
  if (publication.webtoon) {
    return (
      <main>
        <ComicReader publication={publication}>
          {details}
          <SiteFooter />
        </ComicReader>
      </main>
    );
  }
  return (
    <>
      <main>
        <ComicReader publication={publication} />
        {details}
      </main>
      <SiteFooter />
    </>
  );
}
