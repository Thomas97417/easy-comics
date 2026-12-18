import { useState, type RefObject } from "react";
import { Archive, BookOpen, ChevronRight, Clock3, FileText, Files } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PopoverTitle } from "@/components/ui/popover";
import type { ConversationKey, ConversationSummary } from "../types";
import { ArchivedConversations } from "./archives";
import { ConversationRow } from "./row";

type Props = {
  draftKey: string;
  conversations: ConversationSummary[];
  composing: boolean;
  current?: ConversationSummary;
  currentButton: RefObject<HTMLButtonElement | null>;
  activePageId: string;
  pageName: (item: ConversationSummary) => string;
  webtoon: boolean;
  choose: (key: ConversationKey) => void;
};

export function ConversationList({ conversations, composing, current, draftKey, choose, currentButton, activePageId, pageName, webtoon }: Props) {
  const [byPage, setByPage] = useState(false);
  const [archives, setArchives] = useState(false);
  const [renaming, setRenaming] = useState<ConversationKey | null>(null);
  const showHistory = composing || conversations.length > 0;
  if (archives || !showHistory) {
    return <ArchivedConversations draftKey={draftKey} pageName={pageName} choose={choose}
      back={showHistory ? () => setArchives(false) : undefined} />;
  }
  const ordered = conversations.filter((item) => item !== current).sort((a, b) => b.updatedAt - a.updatedAt);
  if (current) ordered.unshift(current);
  const groups = new Map<ConversationSummary["pageId"], ConversationSummary[]>();
  for (const item of ordered) {
    const key = byPage ? (item.pageId === undefined ? activePageId : item.pageId) : undefined;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(item);
  }
  const groupLabel = webtoon ? "Par séquence" : "Par page";
  const editing = !!current && renaming === current.conversationKey;

  return (
    <>
      <div className="flex shrink-0 items-center justify-between gap-1 pl-2.5">
        <PopoverTitle className="text-xs font-medium text-muted-foreground">
          {byPage ? "Historique" : "Conversations récentes"} · {conversations.length}
        </PopoverTitle>
        <Button type="button" variant="ghost" size="sm" className="rounded-md px-2 text-[11px]" disabled={editing || !conversations.length}
          onClick={() => setByPage(!byPage)}>
          {byPage ? <Clock3 aria-hidden="true" /> : <Files aria-hidden="true" />}
          {byPage ? "Récentes" : groupLabel}
        </Button>
      </div>
      <div key={String(byPage)} className="studio-scroll-area min-h-0 divide-y overflow-y-auto overscroll-contain [scrollbar-gutter:auto]">
        {!conversations.length && (
          <p className="px-3 py-4 text-center text-xs text-pretty text-muted-foreground">
            La conversation apparaîtra ici après l’envoi du premier message.
          </p>
        )}
        {[...groups].map(([id, items]) => (
          <section key={id ?? ""} className="grid min-w-0 gap-0.5">
            {byPage && (
              <h3 className="flex min-w-0 items-center gap-1.5 px-2.5 pt-2.5 pb-1 font-medium text-muted-foreground">
                {id === null ? <BookOpen aria-hidden="true" className="size-3.5 shrink-0" /> : <FileText aria-hidden="true" className="size-3.5 shrink-0" />}
                <span className="truncate" title={pageName(items[0])}>{pageName(items[0])}</span>
              </h3>
            )}
            {items.map((item) => (
              <ConversationRow key={item.conversationKey ?? "main"} item={item} selected={item === current}
                editing={editing} rename={setRenaming}
                currentButton={currentButton} draftKey={draftKey} choose={choose} pageName={byPage ? undefined : pageName(item)} />
            ))}
          </section>
        ))}
      </div>
      <div className="border-t pt-1">
        <Button type="button" variant="ghost" className="h-9 w-full justify-start gap-2.5 rounded-md text-muted-foreground"
          disabled={editing} onClick={() => setArchives(true)}>
          <Archive aria-hidden="true" className="size-3.5" />
          Conversations archivées
          <ChevronRight className="ml-auto size-3.5" aria-hidden="true" />
        </Button>
      </div>
    </>
  );
}
