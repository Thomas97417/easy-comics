import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";
import { useConvexAuth, useMutation, usePaginatedQuery } from "convex/react";
import { Bell, BookOpen, Check } from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import { ComicEmpty, ComicLoading, ComicLoadMore, ComicPageIntro, comicButton, comicWidth } from "@/components/comics/comic-layout";
import { formatComicDate } from "@/lib/comic/format";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/notifications")({
  beforeLoad: ({ context, location }) => {
    if (!context.isAuthenticated) throw redirect({ to: "/sign-in", search: { retour: location.href } });
  },
  head: () => ({ meta: [{ title: "Notifications — Easy Comics" }] }),
  component: NotificationsPage,
});

function NotificationsPage() {
  const { isAuthenticated } = useConvexAuth();
  const { results, status, loadMore } = usePaginatedQuery(
    api.comicNotifications.listMine, isAuthenticated ? {} : "skip", { initialNumItems: 20 },
  );
  const markRead = useMutation(api.comicNotifications.markRead);

  async function markAsRead(notificationId: Id<"comicNotifications">) {
    try {
      await markRead({ notificationId });
    } catch {
      toast.error("La notification n’a pas pu être marquée comme lue.");
    }
  }

  return (
    <main>
      <ComicPageIntro title="Notifications" />
      <div className={cn(comicWidth, "py-7 sm:py-9")}>
        {status === "LoadingFirstPage" ? <ComicLoading label="Chargement des notifications…" /> : results.length ? (
          <ul className="mx-auto max-w-3xl divide-y overflow-hidden rounded-xl border bg-card">
            {results.map((item) => (
              <li key={item._id} className={cn("flex items-center gap-2 pr-2 sm:gap-4 sm:pr-4", !item.read && "bg-muted/55")}>
                <Link
                  to="/publications/$publicationId" params={{ publicationId: item.publicationId }}
                  onClick={() => { if (!item.read) void markAsRead(item._id); }}
                  className="flex min-w-0 flex-1 items-start gap-3 p-3.5 focus-visible:ring-2 focus-visible:ring-ring sm:p-4"
                >
                  <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border bg-background text-primary">
                    <BookOpen className="size-4" aria-hidden="true" />
                  </span>
                  <div className="min-w-0 space-y-0.5 text-sm wrap-break-word">
                    <p className="font-bold">{item.title}{!item.read && <span className="sr-only"> (non lue)</span>}</p>
                    <p className="leading-5 text-muted-foreground">
                      {item.seriesTitle
                        ? `${item.creatorName} a publié le chapitre ${item.chapter} de « ${item.seriesTitle} ».`
                        : `${item.creatorName} a publié une nouvelle BD.`}
                    </p>
                    <time className="text-xs text-muted-foreground" dateTime={new Date(item.publishedAt).toISOString()}>{formatComicDate(item.publishedAt)}</time>
                  </div>
                </Link>
                {!item.read && (
                  <Button
                    type="button" variant="ghost" size="icon" className="rounded-lg"
                    aria-label="Marquer comme lue" title="Marquer comme lue" onClick={() => void markAsRead(item._id)}
                  ><Check aria-hidden="true" /></Button>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <ComicEmpty
            icon={Bell} title="Aucune notification"
            detail="Les nouveautés des créateurs que vous suivez et les chapitres des séries que vous aimez arriveront ici."
            action={<Link to="/decouvrir" className={cn(buttonVariants(), comicButton)}>Découvrir les BD</Link>}
          />
        )}
        <ComicLoadMore status={status} onMore={() => loadMore(20)} />
      </div>
    </main>
  );
}
