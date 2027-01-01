import { useRef, useState } from "react";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import type { AgentProps, ConversationKey, ConversationSummary } from "../types";
import { ActivityIcon } from "./activity";
import { ConversationList } from "./list";

type Props = Pick<AgentProps, "editor"> & {
  conversations: ConversationSummary[];
  current?: ConversationSummary;
  draftLabel: string;
  select: (key: ConversationKey) => void;
  composing: boolean;
};

export function ConversationPicker({ editor, conversations, current, draftLabel, select, composing }: Props) {
  const [open, setOpen] = useState(false);
  const currentButton = useRef<HTMLButtonElement>(null);
  const { page, comic, draftKey } = editor;
  const title = composing ? "Nouvelle conversation" : current?.title ?? "Conversations archivées";

  const pages = new Map(comic.pages.map((item, index) =>
    [item.id, item.name.trim() || `${comic.webtoon ? "Séquence" : "Page"} ${index + 1}`],
  ));
  function pageName({ pageId = page.id }: ConversationSummary) {
    if (pageId === null) return "Tout le projet";
    return pages.get(pageId) ?? (comic.webtoon ? "Séquence supprimée" : "Page supprimée");
  }

  const scope = composing ? "Tout le projet" : current && pageName(current);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger
        render={<Button type="button" variant="ghost" />}
        className="h-full min-w-0 flex-1 justify-start gap-1.5 rounded-lg border-0 px-1.5 text-[13px] font-medium hover:bg-foreground/5 dark:hover:bg-foreground/5"
        title={scope ? title + " · " + scope : title}
      >
        <span className="sr-only">Changer de conversation · </span>
        {current?.working && <><ActivityIcon activity="working" compact /><span className="sr-only">En cours</span></>}
        <span className="truncate">{composing ? draftLabel : title}</span>
        {composing && <span className="sr-only"> · {title}</span>}
        {scope && <span className="sr-only"> · {scope}</span>}
        <ChevronDown aria-hidden="true" className="size-3.5 text-muted-foreground group-aria-expanded/button:rotate-180" />
      </PopoverTrigger>
      <PopoverContent
        align="start" sideOffset={8} collisionPadding={8} initialFocus={current ? currentButton : true}
        className="max-h-[min(28rem,var(--available-height))] w-[min(25rem,calc(100vw-1rem))] gap-1 overflow-hidden rounded-xl border p-1.5 shadow-lg ring-0 data-open:animate-none data-closed:animate-none"
        onKeyDown={(event) => {
          if (event.key !== "ArrowDown" && event.key !== "ArrowUp") return;
          if (event.target instanceof Element && event.target.closest("form")) return;
          const buttons = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>("button[data-conversation-item]:enabled"));
          if (!buttons.length) return;
          event.preventDefault();
          const index = buttons.findIndex((button) => button === event.target);
          const down = event.key === "ArrowDown";
          // After archiving a row, Base UI moves focus to the popup itself.
          const next = index < 0 ? (down ? 0 : buttons.length - 1) : (index + (down ? 1 : -1) + buttons.length) % buttons.length;
          buttons[next].focus();
        }}
      >
        <ConversationList
          draftKey={draftKey}
          conversations={conversations}
          composing={composing}
          current={current}
          currentButton={currentButton}
          activePageId={page.id}
          pageName={pageName}
          webtoon={!!comic.webtoon}
          choose={(key) => {
            setOpen(false);
            if (!current || key !== current.conversationKey) select(key);
          }}
        />
      </PopoverContent>
    </Popover>
  );
}
