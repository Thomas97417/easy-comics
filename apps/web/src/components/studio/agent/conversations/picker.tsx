import { useEffect, useRef, useState } from "react";
import { ChevronDown, LoaderCircle, MessagesSquare } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { AgentProps, ConversationKey, ConversationSummary } from "../types";
import { ConversationList, ConversationLabel } from "./list";
import { NewConversation } from "./new-conversation";

type Props = Pick<AgentProps, "editor" | "visible"> & {
  conversations: ConversationSummary[];
  selected: ConversationKey;
  select: (key: ConversationKey) => void;
};

export function ConversationPicker({ editor, conversations, selected, visible, select }: Props) {
  const [open, setOpen] = useState(false);
  const currentButton = useRef<HTMLButtonElement>(null);
  const { page, comic, draftKey } = editor;
  const current = conversations.find((item) => item.conversationKey === selected);
  const backgroundWork = conversations.some((item) => item !== current && item.working);
  useEffect(() => { setOpen(false); }, [visible, selected, draftKey]);
  if (!current) return null;

  const pages = new Map(comic.pages.map((item, index) =>
    [item.id, item.name.trim() || `${comic.webtoon ? "Séquence" : "Page"} ${index + 1}`],
  ));
  function pageName({ pageId = page.id }: ConversationSummary) {
    if (pageId === null) return "Tout le projet";
    return pages.get(pageId) ?? (comic.webtoon ? "Séquence supprimée" : "Page supprimée");
  }

  return (
    <div className="grid shrink-0 grid-cols-[minmax(0,1fr)_2.75rem] items-center border-b bg-card px-2 py-1">
      <Popover open={visible && open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={<Button type="button" variant="ghost" />}
          className="h-auto min-h-11 min-w-0 justify-start gap-2.5 rounded-md px-2 py-1.5 text-left"
          title={current.title}
        >
          <span className="sr-only">Changer de conversation · </span>
          {current.working ? (
            <><LoaderCircle aria-hidden="true" className="text-primary motion-safe:animate-spin" /><span className="sr-only">En cours</span></>
          ) : <MessagesSquare aria-hidden="true" className="text-muted-foreground" />}
          <ConversationLabel item={current} pageName={pageName(current)} compact />
          {backgroundWork && !current.working && !open && (
            <span title="Génération dans une autre conversation">
              <LoaderCircle aria-hidden="true" className="size-3.5 text-muted-foreground motion-safe:animate-spin" />
              <span className="sr-only">Génération dans une autre conversation</span>
            </span>
          )}
          <ChevronDown aria-hidden="true" className="size-3.5 text-muted-foreground group-aria-expanded/button:rotate-180" />
        </PopoverTrigger>
        <PopoverContent
          align="start" sideOffset={9} initialFocus={currentButton}
          className="max-h-[min(28rem,var(--available-height))] w-[calc(var(--anchor-width)+2.75rem)] max-w-[calc(100vw-1rem)] gap-1 overflow-hidden rounded-xl border p-1.5 shadow-xl ring-0"
        >
          <ConversationList
            key={selected ?? "main"}
            draftKey={draftKey}
            conversations={conversations}
            current={current}
            currentButton={currentButton}
            activePageId={page.id}
            pageName={pageName}
            webtoon={!!comic.webtoon}
            choose={(key) => {
              setOpen(false);
              if (key !== selected) select(key);
            }}
          />
        </PopoverContent>
      </Popover>
      <div className="flex items-center justify-end before:mr-1 before:h-5 before:border-l before:border-border">
        <NewConversation editor={editor} pages={pages} select={select} visible={visible} />
      </div>
    </div>
  );
}
