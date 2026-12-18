import { useLayoutEffect, useRef, useState } from "react";
import { useConvexAuth, usePaginatedQuery, useQuery } from "convex/react";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { ProviderKeyPreviews } from "@my-better-t-app/backend/agent/key-preview";
import type { AgentOptions, DirectProvider, ProviderConnections } from "@my-better-t-app/backend/agent/models";
import { BillingContext, useAgentAccess } from "@/components/subscription/access";
import { Chat, type ChatProps } from "./chat";
import { AgentConnections } from "./connections";
import { ConversationPicker } from "./conversations/picker";
import { AgentLoading } from "./loading";
import { AgentSetup } from "./setup";
import type { AgentProps, ConversationKey, ConversationSummary, OpenConnections } from "./types";

type Props = AgentProps & {
  conversations: ConversationSummary[] | undefined;
  selected: ConversationKey;
  select: (key: ConversationKey) => void;
  draftId?: string;
  start: () => void;
};

export default function AgentPanel(props: Props) {
  const { isLoading, isAuthenticated } = useConvexAuth();
  const user = useQuery(api.auth.getCurrentUser, isAuthenticated ? {} : "skip");
  const connection = useAgentAccess(user?._id);
  const { editor, conversations } = props;
  if (!editor.ready || isLoading || (isAuthenticated && (!conversations || !user || !connection))) {
    return <AgentLoading />;
  }
  if (!isAuthenticated || !user || !connection || !conversations) return <AgentSetup mode="sign-in" />;
  const connections = { trame: !!connection.billing?.subscription, openrouter: connection.connected, gemini: !!connection.gemini, openai: !!connection.openai };
  return (
    <BillingContext.Provider value={connection.billing}>
      <Chats
        key={`${user._id}:${editor.draftKey}`}
        {...props}
        conversations={conversations}
        connections={connections}
        keyPreviews={connection.keyPreviews}
      />
    </BillingContext.Provider>
  );
}

function Chats({ conversations, selected, select, draftId, start, connections, keyPreviews, ...props }: Props & {
  conversations: ConversationSummary[];
  connections: ProviderConnections;
  keyPreviews?: ProviderKeyPreviews;
}) {
  // Keep each visited composer and its pending uploads mounted while switching conversations.
  const [options, setOptions] = useState<{ key: string; settings: AgentOptions }>();
  const draftSettings = options?.key === draftId ? options?.settings : undefined;
  const composing = draftId !== undefined && selected === draftId;
  const hasConversation = composing || conversations.length > 0;
  const [visited, setVisited] = useState<ConversationKey[]>([]);
  if (hasConversation && !visited.includes(selected)) setVisited((keys) => [...keys, selected]);
  const [connectionView, setConnectionView] = useState<DirectProvider | "all" | null>(null);
  const managingConnections = props.visible && connectionView !== null;
  const conversationArea = useRef<HTMLDivElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);

  const openConnections: OpenConnections = (provider) => {
    returnFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setConnectionView(provider ?? "all");
  };

  useLayoutEffect(() => {
    if (connectionView || !returnFocus.current) return;
    const previous = returnFocus.current;
    returnFocus.current = null;
    const area = conversationArea.current;
    if (props.visible) (area?.contains(previous) ? previous : area)?.focus({ preventScroll: true });
  }, [connectionView, props.visible]);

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
      <div
        ref={conversationArea}
        hidden={managingConnections}
        tabIndex={-1}
        className={managingConnections ? undefined : "flex min-h-0 flex-1 flex-col outline-none"}
      >
        <ConversationPicker
          editor={props.editor}
          conversations={conversations}
          selected={selected}
          visible={props.visible && !managingConnections}
          select={select}
          start={start}
          draftRole={composing ? draftSettings?.role ?? "general" : undefined}
        />
        {!hasConversation && (
          <p className="px-6 py-10 text-center text-sm text-balance text-muted-foreground">
            Toutes les conversations sont archivées. Restaurez un fil ou créez une conversation avec le bouton +.
          </p>
        )}
        {visited.map((key) => {
          const current = hasConversation && selected === key;
          return (
            <div key={key ?? "main"} hidden={!current} className={current ? "flex min-h-0 flex-1 flex-col" : undefined}>
              <ConversationChat
                {...props}
                visible={props.visible && current && !managingConnections}
                conversationKey={key}
                draftSettings={key === draftId ? draftSettings : undefined}
                onDraftSettings={key && key === draftId ? (settings) => setOptions({ key, settings }) : undefined}
                selected={current}
                claimCommit={claimCommit}
                connections={connections}
                openConnections={openConnections}
              />
            </div>
          );
        })}
      </div>
      {managingConnections && (
        <AgentConnections
          connections={connections}
          keyPreviews={keyPreviews}
          provider={connectionView === "all" ? undefined : connectionView}
          close={() => setConnectionView(null)}
        />
      )}
    </>
  );
}

function ConversationChat({ draftSettings, ...props }: ChatProps & { draftSettings?: AgentOptions }) {
  const args = { draftKey: props.editor.draftKey, conversationKey: props.conversationKey };
  const thread = useQuery(api.agent.studio.get, args);
  const { results, status, loadMore } = usePaginatedQuery(api.agent.studio.messages, args, { initialNumItems: 10 });
  if (!thread || status === "LoadingFirstPage") return <AgentLoading />;

  return (
    <Chat
      {...props}
      thread={{
        ...thread,
        settings: draftSettings ?? thread.settings,
        turns: [...results].reverse(),
        loadEarlier: status === "CanLoadMore" ? () => loadMore(10) : undefined,
        loadingEarlier: status === "LoadingMore",
      }}
    />
  );
}
