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
      className={cn(buttonVariants({ variant: "ghost", size: "icon" }), "relative rounded-lg sm:size-10")}
    >
      <Bell className="size-[18px]" aria-hidden="true" />
      {hasUnread && <span className="absolute top-1 right-1 size-2.5 rounded-full border-2 border-background bg-primary sm:top-1.5 sm:right-1.5" />}
    </Link>
  );
}
