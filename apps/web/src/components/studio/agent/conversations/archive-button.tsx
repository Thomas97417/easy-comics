import { useState } from "react";
import { useMutation } from "convex/react";
import { Archive, ArchiveRestore, LoaderCircle } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import { comicActionMessage } from "@/lib/comic/errors";
import { IconButton } from "../../studio-controls";
import type { ConversationKey, ConversationSummary } from "../types";

export function ArchiveButton({ draftKey, item, restore }: {
  draftKey: string;
  item: ConversationSummary;
  restore?: (key: ConversationKey) => void;
}) {
  const change = useMutation(api.agent.studio.setConversationArchived);
  const [busy, setBusy] = useState(false);
  const { conversationKey, title } = item;

  async function toggle() {
    if (busy) return;
    setBusy(true);
    try {
      await change({ draftKey, conversationKey, archived: !restore });
      if (restore) restore(conversationKey);
      else if (item.working) toast.info("Conversation archivée", "La génération se poursuit dans les archives.");
    } catch (error) {
      toast.error(comicActionMessage(error, restore ? "Impossible de restaurer la conversation." : "Impossible d’archiver la conversation."));
    } finally {
      setBusy(false);
    }
  }

  const Icon = busy ? LoaderCircle : restore ? ArchiveRestore : Archive;
  const icon = <Icon aria-hidden="true" className={busy ? "size-3.5 motion-safe:animate-spin" : "size-3.5"} />;
  return restore ? (
    <Button variant="ghost" size="sm" type="button" data-conversation-item disabled={busy} onClick={toggle} aria-label={`Restaurer « ${title} »`}
      className="h-9 gap-1.5 rounded-md px-2 text-primary">
      {icon} Restaurer
    </Button>
  ) : (
    <IconButton label={`Archiver « ${title} »`} title="Archiver la conversation" disabled={busy} onClick={toggle}>
      {icon}
    </IconButton>
  );
}
