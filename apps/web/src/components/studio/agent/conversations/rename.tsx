import { useState } from "react";
import { useMutation } from "convex/react";
import { Check, X } from "lucide-react";
import { maxConversationTitle } from "@my-better-t-app/backend/agent/models";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { comicActionMessage } from "@/lib/comic/errors";
import { IconButton } from "../../studio-controls";
import type { ConversationSummary } from "../types";

export function RenameConversation({ draftKey, item, close }: {
  draftKey: string;
  item: ConversationSummary;
  close: () => void;
}) {
  const rename = useMutation(api.agent.studio.renameConversation);
  const [title, setTitle] = useState(item.title);
  const [saving, setSaving] = useState(false);

  async function save() {
    if (saving || !title.trim()) return;
    setSaving(true);
    try {
      await rename({ draftKey, conversationKey: item.conversationKey, title: title.trim() });
      close();
    } catch (error) {
      toast.error(comicActionMessage(error, "Impossible de renommer la conversation."));
      setSaving(false);
    }
  }

  return (
    <form className="flex min-h-13 min-w-0 flex-1 items-center gap-1 p-1.5" aria-busy={saving}
      onSubmit={(event) => { event.preventDefault(); void save(); }}
      onKeyDown={(event) => {
        if (event.key !== "Escape") return;
        event.stopPropagation();
        event.preventDefault();
        if (!saving) close();
      }}>
      <Input
        autoFocus required aria-label="Titre de la conversation" maxLength={maxConversationTitle}
        className="rounded-md bg-background text-foreground" value={title} disabled={saving}
        onFocus={(event) => event.target.select()} onChange={(event) => setTitle(event.target.value)}
      />
      <IconButton type="submit" label="Enregistrer le titre" disabled={saving || !title.trim()} className="text-primary">
        <Check aria-hidden="true" />
      </IconButton>
      <IconButton label="Annuler le renommage" disabled={saving} onClick={close}>
        <X aria-hidden="true" />
      </IconButton>
    </form>
  );
}
