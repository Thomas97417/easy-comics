import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { useConvexAuth, useQuery } from "convex/react";
import { ChevronDown, MessageCircle } from "lucide-react";
import { useState } from "react";
import { mainConversation } from "@/lib/comic/agent/notifications";
import { cn } from "@/lib/utils";
import { ActivityIcon, ActivityLabel, conversationActivity } from "../agent/conversations/activity";
import type { ActiveAgent } from "./project-navigation";
import type { StudioSearch } from "./project-tab";

type Props = {
  search: StudioSearch;
  draftKey?: string;
  agent?: ActiveAgent;
  onOpen: (search: StudioSearch) => void;
  onChoose: () => void;
  showEmpty?: boolean;
};

export function ProjectConversations({ draftKey, search, agent, onOpen, onChoose, showEmpty }: Props) {
  const { isAuthenticated } = useConvexAuth();
  const saved = useQuery(api.agent.studio.conversations, !agent && isAuthenticated && draftKey ? { draftKey } : "skip");
  const [all, setAll] = useState(false);
  const items = (agent?.conversations ?? saved)?.filter(item => !item.implicit)
    .sort((a, b) => b.updatedAt - a.updatedAt);
  if (showEmpty && !items?.length) {
    return <p role="status" className="py-1.5 pl-9 text-xs text-muted-foreground">
      {items ? "Aucune conversation" : "Chargement…"}
    </p>;
  }
  if (!items) return null;
  const composing = agent?.draftId && agent.draftId === agent.selected;
  const current = agent?.visible && !composing ? items.find(item => item.conversationKey === agent.selected) : undefined;
  const visible = all ? items : items.slice(0, 5);
  if (current && !visible.includes(current)) visible[visible.length - 1] = current;
  const row = "flex h-8 w-full items-center gap-2 rounded-lg pr-3 pl-9 text-left text-sm text-foreground/75 hover:bg-foreground/5 hover:text-foreground aria-[current=true]:bg-foreground/[0.09] aria-[current=true]:text-foreground";
  return (
    <div className="min-w-0">
      {composing && agent.visible && (
        <button type="button" aria-current="true" className={row} aria-label="Reprendre le brouillon de conversation" onClick={() => { agent.start(); onChoose(); }}>
          <span className="flex-1 truncate">Nouvelle conversation</span><MessageCircle className="size-3.5" />
        </button>
      )}
      {visible.map(item => {
        const activity = conversationActivity(item);
        const key = item.conversationKey ?? mainConversation;
        return (
          <button key={key} type="button" className={cn(row, item.completion?.unread && "font-semibold")}
            title={item.title} aria-current={item === current} onClick={() => {
              if (agent) agent.openConversation(item.conversationKey);
              else onOpen({ ...search, conversation: key });
              onChoose();
            }}>
            <span className="min-w-0 flex-1 truncate">{item.title}</span>
            {activity && <>
              <ActivityIcon compact activity={activity} />
              <span className="sr-only"><ActivityLabel activity={activity} unread={item.completion?.unread} /></span>
            </>}
          </button>
        );
      })}
      {items.length > 5 && (
        <button type="button" className={cn(row, "text-xs text-muted-foreground")} onClick={() => setAll(!all)}>
          {all ? "Voir moins" : "Voir tout (" + items.length + ")"} <ChevronDown className={cn("size-3", all && "rotate-180")} />
        </button>
      )}
    </div>
  );
}
