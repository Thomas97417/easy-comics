import { linkOptions } from "@tanstack/react-router";
import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { agentConversationLink } from "./agent/notifications";

export type ComicNotification = FunctionReturnType<typeof api.comicNotifications.listMine>["page"][number];

export const followedSeriesLink = linkOptions({ to: "/notifications", search: { vue: "series" } });

export function notificationLink(notification: ComicNotification) {
  return notification.kind === "agent" ? agentConversationLink(notification) : linkOptions({
    to: "/publications/$publicationId",
    params: { publicationId: notification.publicationId },
  });
}
