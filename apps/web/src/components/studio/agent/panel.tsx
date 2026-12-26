import { useContext, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { toast } from "@/components/ui/toast";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { ProviderKeyPreviews } from "@my-better-t-app/backend/agent/key-preview";
import type { AgentOptions, DirectProvider, ProviderConnections } from "@my-better-t-app/backend/agent/models";
import { TurnProviderContext, useDraftSettings, useStudioAgent } from "./studio-agent";
import { Chat, type ChatProps } from "./chat";
import { AgentConnections } from "./connections";
import { ConversationPicker } from "./conversations/picker";
import { AgentLoading } from "./loading";
import { AgentSetup } from "./setup";
import { GuestAnnotations } from "./annotations/studio";
import { StudioAnnotationContext } from "./annotations/mode";
import { StoryStudio } from "../script/story-studio";
import type { AgentProps, ConversationKey, ConversationSummary, OpenConnections } from "./types";

type Props = AgentProps & {
  conversations: ConversationSummary[] | undefined;
  selected: ConversationKey;
  select: (key: ConversationKey) => void;
  draftId?: string;
  start: () => void;
};

export default function AgentPanel(props: Props) {
  const { isLoading, isAuthenticated, user, connection, connections } = useStudioAgent();
  const { editor, conversations } = props;
  if (!editor.ready || isLoading || (isAuthenticated && (!conversations || !user || !connection))) {
    return <AgentLoading />;
  }
  if (!isAuthenticated || !user || !connection || !conversations) return (
    <><AgentSetup mode="sign-in" /><GuestAnnotations editor={editor} /></>
  );
  return (
    <Chats
      key={`${user._id}:${editor.draftKey}`}
      {...props}
      conversations={conversations}
      connections={connections}
      keyPreviews={connection.keyPreviews}
    />
  );
}

function Chats({ conversations, selected, select, draftId, start, connections, keyPreviews, ...props }: Props & {
  conversations: ConversationSummary[];
  connections: ProviderConnections;
  keyPreviews?: ProviderKeyPreviews;
}) {
  const { draftSettings, onDraftSettings } = useDraftSettings(draftId);
  const composing = draftId !== undefined && selected === draftId;
  const hasConversation = composing || conversations.length > 0;
  // Keep each visited composer and its pending uploads mounted while switching conversations.
  const [visited, setVisited] = useState<ConversationKey[]>([]);
  if (hasConversation && !visited.includes(selected)) setVisited((keys) => [...keys, selected]);
  const [connectionView, setConnectionView] = useState<DirectProvider | "all" | null>(null);
  const managingConnections = props.visible && connectionView !== null;
  useLayoutEffect(() => { setConnectionView(null); }, [selected, props.visible]);
  const annotating = useContext(StudioAnnotationContext)?.active;
  const referencing = !!useContext(StoryStudio)?.references;
  useLayoutEffect(() => {
    if ((annotating || referencing) && !hasConversation) start();
    if (annotating) setConnectionView(null);
  }, [annotating, referencing, hasConversation, start]);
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

  // Only one proposal can claim the current editor snapshot, even if two requests finish together.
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
          composing={composing}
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
                conversationTitle={conversations.find(item => item.conversationKey === key)?.title ?? "Nouvelle conversation"}
                draftSettings={key === draftId ? draftSettings : undefined}
                onDraftSettings={key === draftId ? onDraftSettings : undefined}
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
  const { setTurnProvider } = useStudioAgent();
  const args = { draftKey: props.editor.draftKey, conversationKey: props.conversationKey };
  const thread = useQuery(api.agent.studio.get, { ...args, seriesId: props.editor.comic.targetSeries });
  const syncCards = useMutation(api.agent.studio.syncSeriesCards);
  const seriesId = thread?.series?.id;
  const pendingCard = thread?.pendingCard;
  useEffect(() => {
    if (props.selected && seriesId && pendingCard) {
      void syncCards({ draftKey: args.draftKey, seriesId }).catch(() =>
        toast.error("Impossible de synchroniser les fiches de la série."));
    }
  }, [args.draftKey, props.selected, seriesId, pendingCard, syncCards]);
  const { results, status, loadMore } = usePaginatedQuery(api.agent.studio.messages, args, { initialNumItems: 10 });
  if (!thread || status === "LoadingFirstPage") return <AgentLoading selected={props.selected} />;

  return (
    <TurnProviderContext value={props.selected ? setTurnProvider : undefined}>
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
    </TurnProviderContext>
  );
}
