import { LoaderCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import type { ConversationSummary } from "../types";

const activities = {
  working: { label: "En cours", color: "text-muted-foreground" },
  paused: { label: "En pause", color: "text-muted-foreground" },
  answered: { label: "Terminé", color: "text-emerald-700 dark:text-emerald-400" },
  approval: { label: "À valider", color: "text-primary" },
  ready: { label: "À appliquer", color: "text-primary" },
  failed: { label: "Erreur", color: "text-destructive" },
};

export type Activity = keyof typeof activities;

export function conversationActivity(item: ConversationSummary): Activity | undefined {
  if (item.working) return "working";
  if (!item.completion?.unread) return;
  if (item.pendingStatus) return item.pendingStatus;
  if (item.proposal) return "ready";
  // A proposal applied automatically in the background is already complete.
  return item.completion.status === "ready" ? "answered" : item.completion.status;
}

export function ActivityIcon({ activity, compact = false }: { activity: Activity; compact?: boolean }) {
  if (activity === "working") {
    return <LoaderCircle aria-hidden="true" className={cn("text-primary motion-safe:animate-spin", compact ? "size-3.5" : "size-4")} />;
  }
  return (
    <span aria-hidden="true" className={cn("grid shrink-0 place-items-center", !compact && "size-4")}>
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

const priority: Activity[] = ["approval", "ready", "failed", "paused", "answered", "working"];

export function conversationTabActivity(conversations: ConversationSummary[], current?: ConversationSummary) {
  // Le sélecteur affiche déjà la progression du fil ouvert.
  const statuses = new Set(conversations.map((item) => item === current && item.working ? undefined : conversationActivity(item)));
  return priority.find((status) => statuses.has(status));
}
