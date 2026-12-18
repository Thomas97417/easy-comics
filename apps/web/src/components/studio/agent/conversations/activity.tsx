import { LoaderCircle } from "lucide-react";
import { agentCompletionMessages } from "@/lib/comic/agent/notifications";
import { cn } from "@/lib/utils";
import type { ConversationSummary } from "../types";

const activities = {
  working: { label: "En cours", color: "text-muted-foreground" },
  answered: { label: "Terminé", color: "text-emerald-700 dark:text-emerald-400" },
  approval: { label: "À valider", color: "text-primary" },
  ready: { label: "À appliquer", color: "text-primary" },
  failed: { label: "Erreur", color: "text-destructive" },
};

export type Activity = keyof typeof activities;

export function conversationActivity(item: ConversationSummary): Activity | undefined {
  if (item.working) return "working";
  if (item.pendingStatus) return item.pendingStatus;
  if (item.proposal) return "ready";
  if (!item.completion?.unread) return;
  // A proposal applied automatically in the background is already complete.
  return item.completion.status === "ready" ? "answered" : item.completion.status;
}

export function ActivityIcon({ activity }: { activity: Activity }) {
  if (activity === "working") {
    return <LoaderCircle aria-hidden="true" className="size-4 text-primary motion-safe:animate-spin" />;
  }
  return (
    <span aria-hidden="true" className="grid size-4 shrink-0 place-items-center">
      <span className={cn("size-2 rounded-full bg-current", activities[activity].color,
        (activity === "approval" || activity === "ready") && "bg-brand")} />
    </span>
  );
}

export function ActivityLabel({ activity, unread }: { activity: Activity; unread?: boolean }) {
  const { label, color } = activities[activity];
  return (
    <span className={cn("shrink-0 font-medium", color)}>
      {label}
      {unread && activity !== "working" && <span className="sr-only"> · Non lu</span>}
    </span>
  );
}

const priority: Activity[] = ["approval", "ready", "failed", "answered", "working"];

export function BackgroundActivity({ conversations, current }: {
  conversations: ConversationSummary[];
  current?: ConversationSummary;
}) {
  const statuses = new Set(conversations.filter((item) => item !== current).map(conversationActivity));
  const activity = priority.find((status) => statuses.has(status));
  if (!activity || (activity === "working" && current?.working)) return null;
  const label = activity === "working" ? "Génération dans une autre conversation"
    : `Autre conversation · ${agentCompletionMessages[activity]}`;
  return (
    <span title={label}>
      <ActivityIcon activity={activity} />
      <span className="sr-only">{label}</span>
    </span>
  );
}
