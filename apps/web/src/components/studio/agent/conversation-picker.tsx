import { useEffect, useRef, useState } from "react";
import { useMutation } from "convex/react";
import { LoaderCircle, Plus } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { comicActionMessage } from "@/lib/comic/cloud";
import { IconButton } from "../studio-controls";
import type { ConversationKey, ConversationSummary } from "./types";

export function UnreadDot() {
  return (
    <span className="relative inline-flex size-2 shrink-0 rounded-full bg-brand">
      <span className="sr-only">Nouveau résultat</span>
    </span>
  );
}

function Working() {
  return (
    <>
      <LoaderCircle aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground motion-safe:animate-spin" />
      <span className="sr-only">En cours</span>
    </>
  );
}

export function ConversationPicker({
  draftKey,
  conversations,
  selected,
  visible,
  select,
}: {
  draftKey: string;
  conversations: ConversationSummary[];
  selected: ConversationKey;
  visible: boolean;
  select: (key: ConversationKey) => void;
}) {
  const create = useMutation(api.agent.studio.createConversation);
  const [creating, setCreating] = useState(false);
  const active = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (visible) active.current?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [selected, visible]);

  async function addConversation() {
    setCreating(true);
    try {
      const conversationKey = crypto.randomUUID();
      await create({ draftKey, conversationKey });
      select(conversationKey);
    } catch (error) {
      toast.error(comicActionMessage(error, "Impossible de créer la conversation."));
    } finally {
      setCreating(false);
    }
  }

  return (
    <div className="flex shrink-0 items-start gap-1 border-b bg-card py-1 pe-3 ps-2 sm:pe-4 sm:ps-3">
      <div
        role="group"
        aria-label="Conversations de l’atelier"
        className="studio-scroll-area flex min-w-0 flex-1 items-center gap-1 overflow-x-auto overscroll-x-contain p-1 [scrollbar-gutter:auto]"
      >
        {conversations.map(({ conversationKey, title, working, completion }) => {
          const current = conversationKey === selected;
          return (
            <Button
              key={conversationKey ?? "main"}
              ref={current ? active : undefined}
              type="button"
              variant="ghost"
              size="sm"
              aria-pressed={current}
              title={title}
              onClick={() => select(conversationKey)}
              className="max-w-32 shrink-0 gap-1.5 rounded-md px-2 text-muted-foreground aria-pressed:bg-accent aria-pressed:text-accent-foreground"
            >
              <span className="min-w-0 truncate">{title}</span>
              {working && <Working />}
              {completion?.unread && (!current || !visible) && <UnreadDot />}
            </Button>
          );
        })}
      </div>
      <IconButton
        label="Nouvelle conversation"
        className="mt-0.5 size-8 shrink-0"
        aria-busy={creating}
        disabled={creating}
        onClick={() => void addConversation()}
      >
        {creating ? <Working /> : <Plus aria-hidden="true" />}
      </IconButton>
    </div>
  );
}
