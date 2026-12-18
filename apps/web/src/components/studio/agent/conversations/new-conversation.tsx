import { useState } from "react";
import { useMutation } from "convex/react";
import { ChevronDown, LoaderCircle, Plus } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { maxConversationTitle, type AgentRole } from "@my-better-t-app/backend/agent/models";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogContent, DialogFooter, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuRadioGroup, DropdownMenuRadioItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { toast } from "@/components/ui/toast";
import { comicActionMessage } from "@/lib/comic/errors";
import { IconButton, StudioMenu } from "../../studio-controls";
import { RolePicker } from "../role-picker";
import type { AgentProps, ConversationKey } from "../types";

type Props = Pick<AgentProps, "editor" | "visible"> & {
  pages: Map<string, string>;
  select: (key: ConversationKey) => void;
};

export function NewConversation({ editor, pages, select, visible }: Props) {
  const create = useMutation(api.agent.studio.createConversation);
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [pageId, setPageId] = useState(editor.page.id);
  const [role, setRole] = useState<AgentRole>("general");
  const pageName = pages.get(pageId) ?? "Tout le projet";

  async function addConversation(title: string) {
    if (creating) return;
    setCreating(true);
    try {
      const conversationKey = crypto.randomUUID();
      await create({ draftKey: editor.draftKey, conversationKey, pageId: pageId || null, role, title: title || undefined });
      if (pageId && pageId !== editor.page.id) editor.selectPage(pageId);
      setOpen(false);
      select(conversationKey);
    } catch (error) {
      toast.error(comicActionMessage(error, "Impossible de créer la conversation."));
    } finally {
      setCreating(false);
    }
  }

  return (
    <Dialog open={visible && open} onOpenChange={(next) => {
      if (creating) return;
      if (next) {
        setPageId(editor.page.id);
        setRole("general");
      }
      setOpen(next);
    }}>
      <DialogTrigger render={<IconButton label="Nouvelle conversation" className="size-9" />}>
        <Plus aria-hidden="true" className="size-4.5" />
      </DialogTrigger>
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto rounded-xl border shadow-xl ring-0 sm:max-w-xs" showCloseButton={false}>
        <DialogTitle>Nouvelle conversation</DialogTitle>
        <form className="grid min-w-0 gap-4" aria-busy={creating} onSubmit={(event) => {
          event.preventDefault();
          void addConversation(String(new FormData(event.currentTarget).get("title")).trim());
        }}>
          <label className="grid gap-1.5 font-medium">
            Titre (facultatif)
            <Input name="title" placeholder="Titre automatique au premier message" autoComplete="off"
              maxLength={maxConversationTitle} disabled={creating} className="rounded-md bg-background" />
          </label>
          <div className="grid min-w-0 gap-1.5 font-medium">
            Contexte
            <DropdownMenu>
              <DropdownMenuTrigger render={<Button type="button" variant="outline" />} disabled={creating}
                aria-label={`Contexte · ${pageName}`} className="min-w-0 justify-between rounded-md">
                <span className="truncate">{pageName}</span><ChevronDown aria-hidden="true" />
              </DropdownMenuTrigger>
              <StudioMenu className="w-(--anchor-width) max-w-[calc(100vw-2rem)]">
                <DropdownMenuRadioGroup value={pageId} onValueChange={setPageId}>
                  {[...pages, ["", "Tout le projet"]].map(([id, name]) => (
                    <DropdownMenuRadioItem key={id} value={id} closeOnClick>
                      <span className="truncate">{name}</span>
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </StudioMenu>
            </DropdownMenu>
            {!pageId && <p className="font-normal text-muted-foreground">Le fil reste classé dans le projet. L’agent travaille sur la page ouverte.</p>}
          </div>
          <div className="flex items-center justify-between gap-1 font-medium">
            Rôle de l’agent
            <RolePicker role={role} choose={setRole} disabled={creating} />
          </div>
          <DialogFooter className="flex-row justify-end">
            <DialogClose render={<Button type="button" variant="ghost" className="rounded-md" />} disabled={creating}>Annuler</DialogClose>
            <Button type="submit" disabled={creating} className="rounded-md">
              {creating && <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />}Créer
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
