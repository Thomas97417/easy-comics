import { createFileRoute, Link, redirect } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvexAuth, usePaginatedQuery } from "convex/react";
import { Bell, Check } from "lucide-react";
import { Button, buttonVariants } from "@/components/ui/button";
import { ComicEmpty, ComicLoading, ComicLoadMore, ComicPageIntro, comicButton, comicWidth } from "@/components/comics/comic-layout";
import { NotificationSummary } from "@/components/comics/notification-summary";
import { useMarkNotificationRead } from "@/hooks/use-mark-notification-read";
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
  const markAsRead = useMarkNotificationRead();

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
                  onClick={() => { if (!item.read) markAsRead(item._id); }}
                  className="flex min-w-0 flex-1 items-start gap-3 p-3.5 focus-visible:ring-2 focus-visible:ring-ring sm:p-4"
                >
                  <NotificationSummary notification={item} />
                </Link>
                {!item.read && (
                  <Button
                    type="button" variant="ghost" size="icon" className="rounded-lg"
                    aria-label="Marquer comme lue" title="Marquer comme lue" onClick={() => markAsRead(item._id)}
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
