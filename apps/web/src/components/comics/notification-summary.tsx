import { BookOpen, BotMessageSquare } from "lucide-react";
import { agentCompletionMessages } from "@/lib/comic/agent/notifications";
import { formatComicDate } from "@/lib/comic/format";
import type { ComicNotification } from "@/lib/comic/notifications";
import { cn } from "@/lib/utils";

export function NotificationSummary({ notification, compact = false }: {
  notification: ComicNotification;
  compact?: boolean;
}) {
  const { read, publishedAt } = notification;
  const agent = notification.kind === "agent";
  const Icon = agent ? BotMessageSquare : BookOpen;
  const title = agent ? agentCompletionMessages[notification.status] : notification.title;
  const description = agent ? notification.title : publicationDescription(notification);

  return (
    <>
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border bg-background text-primary">
        <Icon className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 space-y-0.5 text-sm wrap-break-word">
        <p className={cn("font-bold", compact && "line-clamp-1")}>
          {title}{!read && <span className="sr-only"> (non lue)</span>}
        </p>
        <p className={cn("leading-5 text-muted-foreground", compact && "line-clamp-2 text-xs leading-4")}>
          {description}
        </p>
        <time className="text-xs text-muted-foreground" dateTime={new Date(publishedAt).toISOString()}>
          {formatComicDate(publishedAt)}
        </time>
      </div>
    </>
  );
}

function publicationDescription({ seriesTitle, creatorName, chapter, updated }: Extract<ComicNotification, { kind: "publication" }>) {
  if (updated) return seriesTitle
    ? `${creatorName} a mis à jour le chapitre ${chapter} de « ${seriesTitle} ».`
    : `${creatorName} a mis à jour cette BD.`;
  return seriesTitle
    ? `${creatorName} a publié le chapitre ${chapter} de « ${seriesTitle} ».`
    : `${creatorName} a publié une nouvelle BD.`;
}
