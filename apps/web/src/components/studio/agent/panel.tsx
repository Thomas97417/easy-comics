import { useLayoutEffect, useRef, useState } from "react";
import { useConvexAuth, usePaginatedQuery, useQuery } from "convex/react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { ProviderConnections } from "@my-better-t-app/backend/agent/models";
import { Chat, type ChatProps } from "./chat";
import { ConversationPicker } from "./conversation-picker";
import { AgentLoading } from "./loading";
import { AgentSetup } from "./setup";
import type { AgentProps, ConversationKey, ConversationSummary } from "./types";

type Props = AgentProps & {
  conversations: ConversationSummary[] | undefined;
  selected: ConversationKey;
  select: (key: ConversationKey) => void;
};

export default function AgentPanel(props: Props) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const user = useQuery(api.auth.getCurrentUser, isAuthenticated ? {} : "skip");
  const connection = useQuery(api.agent.keys.connection, isAuthenticated ? {} : "skip");
  const { editor, conversations } = props;
  if (!editor.ready || isLoading || (isAuthenticated && (!conversations || !user || !connection))) {
    return <AgentLoading />;
  }
  if (!isAuthenticated || !user || !connection || !conversations) return <AgentSetup mode="sign-in" />;
  const connections = { openrouter: connection.connected, gemini: !!connection.gemini, openai: !!connection.openai };
  return <Chats key={user._id} {...props} conversations={conversations} connections={connections} />;
}

function Chats({ conversations, selected, select, connections, ...props }: Props & {
  conversations: ConversationSummary[];
  connections: ProviderConnections;
}) {
  // Keep each visited composer and its pending uploads mounted while switching conversations.
  const [visited, setVisited] = useState<ConversationKey[]>([selected]);
  if (!visited.includes(selected)) setVisited((keys) => [...keys, selected]);

  // Only one proposal can claim the current editor snapshot, even if two agents finish together.
  const applying = useRef(false);
  useLayoutEffect(() => {
    applying.current = false;
  }, [props.editor.comic]);

  function claimCommit() {
    if (applying.current) return false;
    applying.current = true;
    return true;
  }

  return (
    <>
      <ConversationPicker
        draftKey={props.editor.draftKey}
        conversations={conversations}
        selected={selected}
        visible={props.visible}
        select={select}
      />
      {visited.map((key) => {
        const current = selected === key;
        return (
          <div key={key ?? "main"} hidden={!current} className={current ? "flex min-h-0 flex-1 flex-col" : undefined}>
            <ConversationChat
              {...props}
              visible={props.visible && current}
              conversationKey={key}
              selected={current}
              claimCommit={claimCommit}
              connections={connections}
            />
          </div>
        );
      })}
    </>
  );
}

function ConversationChat(props: ChatProps) {
  const args = { draftKey: props.editor.draftKey, conversationKey: props.conversationKey };
  const thread = useQuery(api.agent.studio.get, args);
  const { results, status, loadMore } = usePaginatedQuery(api.agent.studio.messages, args, { initialNumItems: 10 });
  if (!thread || status === "LoadingFirstPage") return <AgentLoading />;

  return (
    <Chat
      {...props}
      thread={{
        ...thread,
        turns: [...results].reverse(),
        loadEarlier: status === "CanLoadMore" ? () => loadMore(10) : undefined,
        loadingEarlier: status === "LoadingMore",
      }}
    />
  );
}
