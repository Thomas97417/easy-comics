import type { RefObject } from "react";
import { Check, LoaderCircle, Pencil } from "lucide-react";
import { agentRoles } from "@my-better-t-app/backend/agent/models";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";
import { IconButton } from "../../studio-controls";
import { roles } from "../role-picker";
import type { ConversationKey, ConversationSummary } from "../types";
import { ArchiveButton } from "./archive-button";
import { RenameConversation } from "./rename";

export function ConversationLabel({ item, pageName, compact }: {
  item: ConversationSummary;
  pageName?: string;
  compact?: boolean;
}) {
  return (
    <span className="grid min-w-0 flex-1 gap-0.5 text-left">
      <span className={cn("text-[13px] leading-4 font-semibold", compact ? "truncate" : "whitespace-normal wrap-anywhere")}>
        {item.title}
      </span>
      <span className="flex min-w-0 gap-1 text-[11.5px] leading-4 font-normal text-muted-foreground">
        {pageName && <><span className="truncate" title={pageName}>{pageName}</span> · </>}
        <span className="shrink-0">{agentRoles[item.role ?? "general"]}</span>
      </span>
    </span>
  );
}

function Activity({ item, selected }: { item: ConversationSummary; selected: boolean }) {
  if (item.working) return (
    <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-muted-foreground">
      <LoaderCircle aria-hidden="true" className="size-3.5 motion-safe:animate-spin" />
      <span className={selected ? "sr-only" : undefined}>En cours</span>
    </span>
  );
  if (!selected && item.completion?.unread) return (
    <span className="flex shrink-0 items-center gap-1.5 text-[11px] text-primary">
      <span className="size-1.5 rounded-full bg-brand" /> Non lu
    </span>
  );
  if (selected || !item.updatedAt) return null;
  const date = new Date(item.updatedAt);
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
  const Icon = selected ? Check : roles[item.role ?? "general"].icon;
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
            <Icon aria-hidden="true" className={selected ? "text-primary" : "text-muted-foreground"} />
            <ConversationLabel item={item} pageName={pageName} />
            <Activity item={item} selected={selected} />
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
