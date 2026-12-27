import type { RefObject } from "react";
import { Check, MessageSquare, Pencil } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { IconButton } from "../../studio-controls";
import type { ConversationKey, ConversationSummary } from "../types";
import { ActivityIcon, ActivityLabel, conversationActivity, type Activity } from "./activity";
import { ArchiveButton } from "./archive-button";
import { RenameConversation } from "./rename";

export function ConversationLabel({ title, pageName, compact, activity, unread }: {
  title: string;
  pageName?: string;
  compact?: boolean;
  activity?: Activity;
  unread?: boolean;
}) {
  return (
    <span className="grid min-w-0 flex-1 gap-0.5 text-left">
      <span className={cn("text-[13px] leading-4 font-semibold", compact ? "truncate" : "whitespace-normal wrap-anywhere")}>
        {title}
      </span>
      {(pageName || activity) && (
        <span className="flex min-w-0 gap-1 text-[11.5px] leading-4 font-normal text-muted-foreground">
          {pageName && <span className="truncate" title={pageName}>{pageName}</span>}
          {pageName && activity && <span>·</span>}
          {activity && <ActivityLabel activity={activity} unread={unread} />}
        </span>
      )}
    </span>
  );
}

function ConversationTime({ updatedAt }: { updatedAt: number }) {
  if (!updatedAt) return null;
  const date = new Date(updatedAt);
  const today = date.toDateString() === new Date().toDateString();
  return (
    <time dateTime={date.toISOString()} title={date.toLocaleString("fr-FR")} className="text-[11px] font-normal text-muted-foreground">
      {today ? date.toLocaleTimeString("fr-FR", { timeStyle: "short" })
        : date.toLocaleDateString("fr-FR", { day: "numeric", month: "short" })}
    </time>
  );
}

type Props = {
  draftKey: string;
  item: ConversationSummary;
  selected: boolean;
  editing: boolean;
  rename: (key: ConversationKey | null) => void;
  currentButton: RefObject<HTMLButtonElement | null>;
  pageName?: string;
  choose: (key: ConversationKey) => void;
};

export function ConversationRow({ draftKey, item, selected, editing, rename, currentButton, pageName, choose }: Props) {
  const Icon = selected ? Check : MessageSquare;
  const activity = conversationActivity(item);
  return (
    <div className={cn("flex items-center rounded-md pr-1", selected && "bg-accent text-accent-foreground")}>
      {selected && editing ? (
        <RenameConversation draftKey={draftKey} item={item} close={() => {
          rename(null);
          requestAnimationFrame(() => currentButton.current?.focus());
        }} />
      ) : (
        <>
          <Button
            type="button" ref={selected ? currentButton : undefined} variant="ghost" aria-current={selected} data-conversation-item
            onClick={() => choose(item.conversationKey)}
            className="h-auto min-h-13 min-w-0 flex-1 justify-start gap-2.5 rounded-md py-2 pr-1.5 pl-2.5 aria-current:hover:bg-accent aria-current:hover:text-accent-foreground"
          >
            {activity ? <ActivityIcon activity={activity} /> :
              <Icon aria-hidden="true" className={selected ? "text-primary" : "text-muted-foreground"} />}
            <ConversationLabel title={item.title} pageName={pageName} activity={activity ?? item.pendingStatus} unread={item.completion?.unread} />
            {!selected && !activity && <ConversationTime updatedAt={item.updatedAt} />}
          </Button>
          {selected && (
            <IconButton label="Renommer la conversation" className="text-accent-foreground" onClick={() => rename(item.conversationKey)}>
              <Pencil aria-hidden="true" className="size-3.5" />
            </IconButton>
          )}
          <ArchiveButton draftKey={draftKey} item={item} />
        </>
      )}
    </div>
  );
}
