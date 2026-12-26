import { useContext, useEffect, useRef, useState } from "react";
import { ChevronDown, MessagesSquare, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ProjectNavigation } from "../../projects/project-navigation";
import { IconButton } from "../../studio-controls";
import type { AgentProps, ConversationKey, ConversationSummary } from "../types";
import { ActivityIcon } from "./activity";
import { ConversationList } from "./list";
import { ConversationLabel } from "./row";

type Props = Pick<AgentProps, "editor" | "visible"> & {
  conversations: ConversationSummary[];
  selected: ConversationKey;
  select: (key: ConversationKey) => void;
  start: () => void;
  composing: boolean;
};

export function ConversationPicker({ editor, conversations, selected, visible, select, start, composing }: Props) {
  const navigation = useContext(ProjectNavigation);
  const [open, setOpen] = useState(false);
  const bar = useRef<HTMLDivElement>(null);
  const currentButton = useRef<HTMLButtonElement>(null);
  const { page, comic, draftKey } = editor;
  const current = conversations.find((item) => item.conversationKey === selected);
  useEffect(() => { setOpen(false); }, [visible, draftKey]);

  const pages = new Map(comic.pages.map((item, index) =>
    [item.id, item.name.trim() || `${comic.webtoon ? "Séquence" : "Page"} ${index + 1}`],
  ));
  function pageName({ pageId = page.id }: ConversationSummary) {
    if (pageId === null) return "Tout le projet";
    return pages.get(pageId) ?? (comic.webtoon ? "Séquence supprimée" : "Page supprimée");
  }

  return (
    <div ref={bar} className="grid shrink-0 grid-cols-[minmax(0,1fr)_2.75rem] mx-auto w-full max-w-3xl items-center px-2 py-1 @min-[500px]/chat:px-4">
      <Popover open={visible && open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={<Button type="button" variant="ghost" />}
          className="h-auto min-h-11 min-w-0 justify-start gap-2.5 rounded-md px-2 py-1.5 text-left"
          title={current?.title}
        >
          <span className="sr-only">Changer de conversation · </span>
          {current?.working ? (
            <><ActivityIcon activity="working" /><span className="sr-only">En cours</span></>
          ) : <MessagesSquare aria-hidden="true" className="text-muted-foreground" />}
          {composing ? <ConversationLabel title="Nouvelle conversation" pageName="Tout le projet" compact /> :
            current ? <ConversationLabel title={current.title} pageName={pageName(current)} compact /> :
            <span className="flex-1 text-[13px] font-semibold">Conversations archivées</span>}
          <ChevronDown aria-hidden="true" className="size-3.5 text-muted-foreground group-aria-expanded/button:rotate-180" />
        </PopoverTrigger>
        <PopoverContent
          anchor={bar} align="start" sideOffset={0} collisionPadding={0}
          collisionAvoidance={{ side: "none", align: "none" }} initialFocus={current ? currentButton : true}
          className="max-h-[min(28rem,var(--available-height))] w-(--anchor-width) max-w-md gap-1 overflow-hidden rounded-xl border p-1.5 shadow-lg ring-0 data-open:animate-none data-closed:animate-none"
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
              if (!current || key !== selected) select(key);
            }}
          />
        </PopoverContent>
      </Popover>
      <div className="flex items-center justify-end before:mr-1 before:h-5 before:border-l before:border-border">
        <IconButton label={navigation ? "Créer une conversation" : "Nouvelle conversation"} className="size-9" onClick={() => {
          setOpen(false);
          start();
        }}>
          <Plus aria-hidden="true" className="size-4.5" />
        </IconButton>
      </div>
    </div>
  );
}
