import { convexQuery } from "@convex-dev/react-query";
import { useSuspenseQuery } from "@tanstack/react-query";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { ArrowLeft, ArrowRight, BookOpen } from "lucide-react";
import { ComicMissing, comicHeadline, comicWidth } from "@/components/comics/comic-layout";
import { ComicReader } from "@/components/comics/comic-reader";
import { FollowCreator, PublicationLike } from "@/components/comics/community-actions";
import { PublicationComments } from "@/components/comics/publication-comments";
import { formatComicDate, formatComicViews } from "@/lib/comic/format";
import { chapterMetadata } from "@/lib/seo/catalog";
import { publicHead } from "@/lib/seo/head";
import { cn } from "@/lib/utils";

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
  if (!publication) return <ComicMissing title="Chapitre introuvable" />;
  const { _id, title, series, creator, genre, publishedAt, description, viewer, previousChapter, nextChapter } = publication;
  return (
    <main className={cn(comicWidth, "space-y-6 py-6 sm:space-y-8 sm:py-9")}>
      <div className="mx-auto max-w-[57rem] space-y-5">
        <Link to="/decouvrir" className="inline-flex items-center gap-2 text-sm font-semibold hover:text-primary">
          <ArrowLeft className="size-4" aria-hidden="true" /> Découvrir
        </Link>
        <div className="space-y-4">
          {series && (
            <Link to="/series/$seriesId" params={{ seriesId: series._id }} className="inline-flex max-w-full items-center gap-2 pb-2 text-sm font-bold wrap-anywhere text-primary hover:underline">
              <BookOpen className="size-4 shrink-0" aria-hidden="true" /> {series.title} · Chapitre {series.chapter ?? 1}
            </Link>
          )}
          <h1 className={cn(comicHeadline, "text-[clamp(2.5rem,6vw,4.5rem)] wrap-anywhere")}>{title}</h1>
          <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm wrap-anywhere text-muted-foreground">
            Par <Link to="/createurs/$creatorId" params={{ creatorId: creator._id }} className="font-bold text-foreground hover:underline">{creator.name}</Link>
            <span aria-hidden="true">·</span>
            {genre && <>{genre} <span aria-hidden="true">·</span></>}
            <time dateTime={new Date(publishedAt).toISOString()}>{formatComicDate(publishedAt)}</time>
            <span aria-hidden="true">·</span>
            <span>{formatComicViews(publication.viewCount)}</span>
          </p>
          {description && <p className="max-w-2xl text-sm leading-6 wrap-break-word whitespace-pre-wrap text-muted-foreground sm:text-base">{description}</p>}
        </div>
      </div>
      <div key={_id} className="mx-auto max-w-[57rem] space-y-5">
        <ComicReader
          publicationId={_id} title={title} pages={publication.pages}
          actions={
            <>
              <PublicationLike publicationId={_id} liked={!!viewer?.liked} count={publication.likeCount} />
              <FollowCreator creatorId={creator._id} viewer={viewer} />
            </>
          }
        />
        {(previousChapter || nextChapter) && (
          <nav aria-label="Chapitres de la série" className="grid gap-3 sm:grid-cols-2">
            {previousChapter && (
              <Link to="/publications/$publicationId" params={{ publicationId: previousChapter._id }} className="flex items-center gap-3 rounded-md border bg-card p-3.5 hover:border-primary">
                <ArrowLeft aria-hidden="true" className="size-4 shrink-0 text-primary" />
                <span className="min-w-0 wrap-break-word"><span className="block text-xs text-muted-foreground">Chapitre précédent</span><strong>{previousChapter.title}</strong></span>
              </Link>
            )}
            {nextChapter && (
              <Link to="/publications/$publicationId" params={{ publicationId: nextChapter._id }} className="flex items-center justify-end gap-3 rounded-md border bg-card p-3.5 text-right hover:border-primary sm:col-start-2">
                <span className="min-w-0 wrap-break-word"><span className="block text-xs text-muted-foreground">Chapitre suivant</span><strong>{nextChapter.title}</strong></span>
                <ArrowRight aria-hidden="true" className="size-4 shrink-0 text-primary" />
              </Link>
            )}
          </nav>
        )}
        <PublicationComments publicationId={_id} count={publication.commentCount} />
      </div>
    </main>
  );
}
