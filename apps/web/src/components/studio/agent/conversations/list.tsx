import { useState, type RefObject } from "react";
import { BookOpen, Check, Clock3, FileText, Files, LoaderCircle, Pencil } from "lucide-react";
import { agentRoles } from "@my-better-t-app/backend/agent/models";
import { Button } from "@/components/ui/button";
import { PopoverTitle } from "@/components/ui/popover";
import { cn } from "@/lib/utils";
import { IconButton } from "../../studio-controls";
import { roles } from "../role-picker";
import type { ConversationKey, ConversationSummary } from "../types";
import { RenameConversation } from "./rename";

type Props = {
  draftKey: string;
  conversations: ConversationSummary[];
  current: ConversationSummary;
  currentButton: RefObject<HTMLButtonElement | null>;
  activePageId: string;
  pageName: (item: ConversationSummary) => string;
  webtoon: boolean;
  choose: (key: ConversationKey) => void;
};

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

export function ConversationList({ conversations, current, draftKey, choose, currentButton, activePageId, pageName, webtoon }: Props) {
  const [byPage, setByPage] = useState(false);
  const [editing, setEditing] = useState(false);
  const ordered = [current, ...conversations.filter((item) => item !== current).sort((a, b) => b.updatedAt - a.updatedAt)];
  const groups = new Map<ConversationSummary["pageId"], ConversationSummary[]>();
  for (const item of ordered) {
    const key = byPage ? (item.pageId === undefined ? activePageId : item.pageId) : undefined;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(item);
  }
  const groupLabel = webtoon ? "Par séquence" : "Par page";

  function row(item: ConversationSummary) {
    const selected = item === current;
    const Icon = selected ? Check : roles[item.role ?? "general"].icon;
    return (
      <div key={item.conversationKey ?? "main"} className={cn("flex items-center rounded-md", selected && "bg-accent text-accent-foreground")}>
        {selected && editing ? (
          <RenameConversation draftKey={draftKey} item={item} close={() => {
            setEditing(false);
            requestAnimationFrame(() => currentButton.current?.focus());
          }} />
        ) : (
          <>
            <Button
              type="button" ref={selected ? currentButton : undefined} variant="ghost" aria-current={selected}
              onClick={() => choose(item.conversationKey)}
              className="h-auto min-h-13 min-w-0 flex-1 justify-start gap-2.5 rounded-md px-2.5 py-2 aria-current:hover:bg-accent aria-current:hover:text-accent-foreground"
            >
              <Icon aria-hidden="true" className={selected ? "text-primary" : "text-muted-foreground"} />
              <ConversationLabel item={item} pageName={byPage ? undefined : pageName(item)} />
              <Activity item={item} selected={selected} />
            </Button>
            {selected && (
              <IconButton label="Renommer la conversation" className="mr-1 size-9 text-accent-foreground" onClick={() => setEditing(true)}>
                <Pencil aria-hidden="true" className="size-3.5" />
              </IconButton>
            )}
          </>
        )}
      </div>
    );
  }

  return (
    <>
      <div className="flex shrink-0 items-center justify-between gap-1 pl-2.5">
        <PopoverTitle className="text-xs font-medium text-muted-foreground">
          {byPage ? "Historique" : "Conversations récentes"} · {conversations.length}
        </PopoverTitle>
        <Button type="button" variant="ghost" size="sm" className="rounded-md px-2 text-[11px]" disabled={editing}
          onClick={() => setByPage(!byPage)}>
          {byPage ? <Clock3 aria-hidden="true" /> : <Files aria-hidden="true" />}
          {byPage ? "Récentes" : groupLabel}
        </Button>
      </div>
      <div key={String(byPage)} className="studio-scroll-area min-h-0 divide-y overflow-y-auto overscroll-contain [scrollbar-gutter:auto]"
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button[aria-current]"));
          const index = buttons.findIndex((button) => button === event.target);
          if (index < 0) return;
          event.preventDefault();
          buttons[(index + (event.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length].focus();
        }}>
        {[...groups].map(([id, items]) => (
          <section key={id ?? ""} className="grid min-w-0 gap-0.5">
            {byPage && (
              <h3 className="flex min-w-0 items-center gap-1.5 px-2.5 pt-2.5 pb-1 font-medium text-muted-foreground">
                {id === null ? <BookOpen aria-hidden="true" className="size-3.5 shrink-0" /> : <FileText aria-hidden="true" className="size-3.5 shrink-0" />}
                <span className="truncate" title={pageName(items[0])}>{pageName(items[0])}</span>
              </h3>
            )}
            {items.map(row)}
          </section>
        ))}
      </div>
    </>
  );
}
