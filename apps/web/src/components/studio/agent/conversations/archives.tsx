import { useQuery } from "convex/react";
import { ArrowLeft, LoaderCircle } from "lucide-react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { PopoverTitle } from "@/components/ui/popover";
import { IconButton } from "../../studio-controls";
import { roles } from "../role-picker";
import type { ConversationKey, ConversationSummary } from "../types";
import { ArchiveButton } from "./archive-button";
import { ConversationLabel } from "./row";

export function ArchivedConversations({ draftKey, back, choose, pageName }: {
  draftKey: string;
  back?: () => void;
  choose: (key: ConversationKey) => void;
  pageName: (item: ConversationSummary) => string;
}) {
  const archived = useQuery(api.agent.studio.conversations, { draftKey, archived: true });
  return (
    <>
      <div className="flex min-h-8 shrink-0 items-center gap-1">
        {back && (
          <IconButton label="Retour aux conversations" onClick={back} autoFocus>
            <ArrowLeft aria-hidden="true" />
          </IconButton>
        )}
        <PopoverTitle className="px-1 text-xs font-medium text-muted-foreground">
          Conversations archivées{archived && ` · ${archived.length}`}
        </PopoverTitle>
      </div>
      <div className="studio-scroll-area min-h-0 overflow-y-auto overscroll-contain [scrollbar-gutter:auto]">
        {!archived ? <p role="status" className="p-4 text-center text-muted-foreground">Chargement…</p>
          : !archived.length ? <p className="p-4 text-center text-muted-foreground">Aucune conversation archivée.</p>
          : [...archived].sort((a, b) => (b.archivedAt ?? 0) - (a.archivedAt ?? 0)).map((item) => {
            const Icon = item.working ? LoaderCircle : roles[item.role ?? "general"].icon;
            return (
              <div key={item.conversationKey ?? "main"} className="flex min-h-13 items-center gap-2.5 py-2 pr-1 pl-2.5">
                <Icon aria-hidden="true" className={item.working ? "size-4 shrink-0 text-primary motion-safe:animate-spin" : "size-4 shrink-0 text-muted-foreground"} />
                <ConversationLabel item={item} pageName={pageName(item)} />
                <ArchiveButton draftKey={draftKey} item={item} restore={choose} />
              </div>
            );
          })}
      </div>
    </>
  );
}
