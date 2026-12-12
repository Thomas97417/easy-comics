import { Link } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvexAuth, useQuery } from "convex/react";
import { ArrowRight, Bell } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { useMarkNotificationRead } from "@/hooks/use-mark-notification-read";
import { cn } from "@/lib/utils";
import { NotificationSummary } from "./notification-summary";

const recentPagination = { cursor: null, numItems: 5 };

export function NotificationMenu() {
  const { isAuthenticated } = useConvexAuth();
  const [hasOpened, setHasOpened] = useState(false);
  const hasUnread = useQuery(api.comicNotifications.hasUnread, isAuthenticated ? {} : "skip");
  const recent = useQuery(
    api.comicNotifications.listMine,
    isAuthenticated && hasOpened ? { paginationOpts: recentPagination } : "skip",
  );
  const markAsRead = useMarkNotificationRead();

  if (!isAuthenticated) return null;
  const label = hasUnread ? "Notifications non lues" : "Notifications";

  return (
    <DropdownMenu onOpenChange={(open) => { if (open) setHasOpened(true); }}>
      <DropdownMenuTrigger
        aria-label={label}
        title={label}
        render={
          <Button
            type="button" variant="ghost" size="icon"
            className="size-10 cursor-pointer rounded-lg text-muted-foreground transition-colors hover:text-primary aria-expanded:bg-muted aria-expanded:text-primary sm:size-11"
          />
        }
      >
        <span className="relative" aria-hidden="true">
          <Bell className="size-[18px]" />
          {hasUnread && <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-background bg-primary" />}
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        align="end"
        sideOffset={10}
        className="flex w-96 max-w-[calc(100vw-2rem)] flex-col overflow-y-hidden rounded-2xl border border-[var(--site-ink)] p-1.5 shadow-[3px_4px_0_var(--site-shadow)]"
      >
        <DropdownMenuGroup className="flex min-h-0 flex-col">
          <DropdownMenuLabel className="shrink-0 px-3 py-2.5 text-base font-extrabold text-foreground">
            Dernières notifications
          </DropdownMenuLabel>
          <div className="min-h-0 overflow-y-auto overscroll-y-contain">
            {recent === undefined ? (
              <p role="status" className="px-3 py-4 text-sm text-muted-foreground">Chargement…</p>
            ) : !recent.page.length ? (
              <p className="px-3 py-4 text-sm text-muted-foreground">Aucune notification pour le moment.</p>
            ) : recent.page.map((item) => (
              <DropdownMenuItem
                key={item._id}
                render={<Link to="/publications/$publicationId" params={{ publicationId: item.publicationId }} />}
                onClick={() => { if (!item.read) markAsRead(item._id); }}
                className={cn(
                  "cursor-pointer items-start gap-2.5 rounded-lg px-2.5 py-2 hover:bg-muted",
                  !item.read && "bg-muted/45",
                )}
              >
                <NotificationSummary notification={item} compact />
                {!item.read && <span aria-hidden="true" className="mt-1.5 size-2 shrink-0 rounded-full bg-primary" />}
              </DropdownMenuItem>
            ))}
          </div>
        </DropdownMenuGroup>
        <DropdownMenuSeparator className="mx-1 my-1.5 shrink-0" />
        <DropdownMenuItem
          render={<Link to="/notifications" />}
          className="min-h-10 shrink-0 cursor-pointer justify-between gap-2 rounded-lg px-3 text-sm font-bold text-primary hover:bg-muted"
        >
          Voir toutes les notifications <ArrowRight className="size-4" aria-hidden="true" />
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
