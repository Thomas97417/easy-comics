import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import { BookOpen } from "lucide-react";
import { formatComicDate } from "@/lib/comic/format";
import { cn } from "@/lib/utils";

type ComicNotification = FunctionReturnType<typeof api.comicNotifications.listMine>["page"][number];

export function NotificationSummary({ notification, compact = false }: {
  notification: ComicNotification;
  compact?: boolean;
}) {
  const { title, read, seriesTitle, creatorName, chapter, publishedAt } = notification;

  return (
    <>
      <span className="mt-0.5 grid size-8 shrink-0 place-items-center rounded-lg border bg-background text-primary">
        <BookOpen className="size-4" aria-hidden="true" />
      </span>
      <div className="min-w-0 flex-1 space-y-0.5 text-sm wrap-break-word">
        <p className={cn("font-bold", compact && "line-clamp-1")}>
          {title}{!read && <span className="sr-only"> (non lue)</span>}
        </p>
        <p className={cn("leading-5 text-muted-foreground", compact && "line-clamp-2 text-xs leading-4")}>
          {seriesTitle
            ? `${creatorName} a publié le chapitre ${chapter} de « ${seriesTitle} ».`
            : `${creatorName} a publié une nouvelle BD.`}
        </p>
        <time className="text-xs text-muted-foreground" dateTime={new Date(publishedAt).toISOString()}>
          {formatComicDate(publishedAt)}
        </time>
      </div>
    </>
  );
}
