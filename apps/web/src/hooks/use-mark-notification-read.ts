import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { Id } from "@my-better-t-app/backend/convex/_generated/dataModel";
import { useMutation } from "convex/react";
import { toast } from "@/components/ui/toast";

export function useMarkNotificationRead() {
  const markRead = useMutation(api.comicNotifications.markRead);

  return (notificationId: Id<"comicNotifications">) => {
    void markRead({ notificationId }).catch(() => {
      toast.error("La notification n’a pas pu être marquée comme lue.");
    });
  };
}
