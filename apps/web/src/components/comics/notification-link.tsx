import { Link } from "@tanstack/react-router";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvexAuth, useQuery } from "convex/react";
import { Bell } from "lucide-react";
import { buttonVariants } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export function NotificationLink() {
  const { isAuthenticated } = useConvexAuth();
  const hasUnread = useQuery(api.comicNotifications.hasUnread, isAuthenticated ? {} : "skip");
  if (!isAuthenticated) return null;
  const label = hasUnread ? "Notifications non lues" : "Notifications";
  return (
    <Link
      to="/notifications" aria-label={label} title={label}
      className={cn(
        buttonVariants({ variant: "ghost" }),
        "h-10 min-w-10 gap-2 rounded-lg px-2.5 text-muted-foreground transition-colors hover:text-primary aria-[current=page]:bg-muted aria-[current=page]:text-primary sm:h-11 sm:min-w-11",
      )}
    >
      <span className="relative">
        <Bell className="size-[18px]" aria-hidden="true" />
        {hasUnread && <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-background bg-primary" />}
      </span>
      <span className="hidden text-sm font-semibold min-[1120px]:inline">Notifications</span>
    </Link>
  );
}
