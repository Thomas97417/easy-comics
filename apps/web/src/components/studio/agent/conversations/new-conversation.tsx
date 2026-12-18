import { useState } from "react";
import { useMutation } from "convex/react";
import { LoaderCircle, Plus } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { toast } from "@/components/ui/toast";
import { comicActionMessage } from "@/lib/comic/errors";
import { IconButton } from "../../studio-controls";
import type { ConversationKey } from "../types";

type Props = {
  draftKey: string;
  select: (key: ConversationKey) => void;
};

export function NewConversation({ draftKey, select }: Props) {
  const create = useMutation(api.agent.studio.createConversation);
  const [creating, setCreating] = useState(false);

  async function addConversation() {
    if (creating) return;
    setCreating(true);
    try {
      const conversationKey = crypto.randomUUID();
      await create({ draftKey, conversationKey, role: "general", pageId: null });
      select(conversationKey);
    } catch (error) {
      toast.error(comicActionMessage(error, "Impossible de créer la conversation."));
    } finally {
      setCreating(false);
    }
  }

  return (
    <IconButton
      label="Nouvelle conversation"
      className="size-9"
      onClick={addConversation}
      disabled={creating}
      aria-busy={creating}
    >
      {creating ? <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" /> :
        <Plus aria-hidden="true" className="size-4.5" />}
    </IconButton>
  );
}
