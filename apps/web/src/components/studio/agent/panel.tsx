import { useId, useRef, useState } from "react";
import { useConvexAuth, useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { toast } from "sonner";
import { ZodError } from "zod";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { contextSchema } from "@my-better-t-app/backend/agent/commands";
import { TooltipProvider } from "@/components/ui/tooltip";
import { comicActionMessage } from "@/lib/comic/cloud";
import { compose } from "@/lib/comic/agent/compose";
import { readProject } from "@/lib/comic/agent/project";
import { uploadPageReference, uploadReference } from "@/lib/comic/agent/files";
import { Composer } from "./composer";
import { AgentLoading } from "./loading";
import { Messages } from "./messages";
import { Options } from "./options";
import { References } from "./references";
import { AgentSetup } from "./setup";
import { useProposal } from "./use-proposal";
import type { AgentProps, ComposerAttachment, Conversation } from "./types";

export default function AgentPanel(props: AgentProps) {
  const { editor } = props;
  const { isLoading, isAuthenticated } = useConvexAuth();
  const args = isAuthenticated && editor.ready ? { draftKey: editor.draftKey } : "skip";
  const user = useQuery(api.auth.getCurrentUser, isAuthenticated ? {} : "skip");
  const connection = useQuery(api.agent.keys.connection, isAuthenticated ? {} : "skip");
  const thread = useQuery(api.agent.studio.get, args);
  const { results, status, loadMore } = usePaginatedQuery(api.agent.studio.messages, args, {
    initialNumItems: 10,
  });
  if (
    !editor.ready ||
    isLoading ||
    (isAuthenticated && (!thread || !user || !connection || status === "LoadingFirstPage"))
  ) {
    return <AgentLoading />;
  }
  if (!isAuthenticated || !thread || !user || !connection) return <AgentSetup mode="sign-in" />;
  if (!connection.connected && results.length === 0) return <AgentSetup mode="connect" />;

  const loadEarlier = status === "CanLoadMore" ? () => loadMore(10) : undefined;
  return (
    <Chat
      key={user._id}
      {...props}
      thread={{
        ...thread,
        turns: [...results].reverse(),
        loadEarlier,
        loadingEarlier: status === "LoadingMore",
      }}
      connected={connection.connected}
    />
  );
}

function Chat({ thread, connected, ...props }: AgentProps & { thread: Conversation; connected: boolean }) {
  const { editor, visible } = props;
  const { draftKey, comic, page, selectedLayers } = editor;
  const [referencesOpen, setReferencesOpen] = useState(false);
  const referencesId = useId();
  const referencesTrigger = useRef<HTMLButtonElement>(null);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const active = thread.turns.find((t) => t._id === thread.active);
  const proposal = useProposal(props, active);
  const send = useMutation(api.agent.turns.send);
  const selectedImages = selectedLayers.filter((layer) => layer.kind === "image").slice(0, 4);
  const showReferences = connected && referencesOpen;

  function closeReferences() {
    setReferencesOpen(false);
    referencesTrigger.current?.focus({ preventScroll: true });
  }

  async function run(action: () => Promise<unknown>) {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      await action();
      return true;
    } catch (error) {
      toast.error(
        error instanceof ZodError
          ? "Vérifiez le découpage et la longueur des textes."
          : comicActionMessage(
              error,
              error instanceof Error && !error.message.includes("CONVEX")
                ? error.message
                : "Impossible de terminer cette action.",
            ),
      );
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }
  async function submit(text: string, attachments: ComposerAttachment[]) {
    const ok = await run(async () => {
      const requestId = crypto.randomUUID();
      const context = contextSchema.parse(readProject(comic, page, editor.selectedEntryIds));
      proposal.origin.current = { requestId, comic, revision: editor.cloud?.revision };
      const uploaded = await Promise.all(
        attachments.map(async (item) => {
          if (item.kind === "image") return { file: await uploadReference(draftKey, item.file) };
          return {
            file: await uploadPageReference(draftKey, item.page),
            pageName: item.page.name.trim().slice(0, 200) || "Planche",
          };
        }),
      );
      const referencePages = uploaded.flatMap(({ file, pageName }) => pageName ? [{ file, name: pageName }] : []);
      const sources = await Promise.all(
        selectedImages.map(async (layer) => ({
          layerId: layer.id,
          file: await uploadReference(draftKey, layer.source),
        })),
      );
      await send({
        draftKey,
        requestId,
        text,
        context: JSON.stringify(context),
        attachments: uploaded.map(({ file }) => file),
        referencePages: referencePages.length ? referencePages : undefined,
        sources,
        revisionOf: active?.status === "approval" ? active._id : undefined,
      });
    });
    if (ok) setReferencesOpen(false);
    return !!ok;
  }

  return (
    <TooltipProvider delay={300}>
      {!connected && <AgentSetup mode="reconnect" />}
      {thread.turns.length > 0 && (
        <Messages
          draftKey={draftKey}
          turns={thread.turns}
          loadEarlier={thread.loadEarlier}
          loadingEarlier={thread.loadingEarlier}
          active={active}
          visible={visible}
          hidden={showReferences}
          busy={busy}
          connected={connected}
          run={run}
          proposal={proposal}
          check={(plan) => {
            if (active) compose(comic, active.scope, plan, new Map(), true);
          }}
        />
      )}
      {showReferences && (
        <References
          id={referencesId}
          draftKey={draftKey}
          cards={thread.cards}
          selection={selectedImages[0]?.source}
          close={closeReferences}
        />
      )}
      {connected && (
        <Composer
          editor={editor}
          empty={thread.turns.length === 0}
          referencesOpen={showReferences}
          busy={busy}
          active={!!thread.active}
          revising={active?.status === "approval"}
          reuseAttachments={active?.status === "approval" && active.attachments.length > 0}
          submit={submit}
          options={
            <Options
              draftKey={draftKey}
              settings={thread.settings}
              toggleReferences={() => setReferencesOpen((open) => !open)}
              referencesId={referencesId}
              referencesOpen={showReferences}
              referencesTrigger={referencesTrigger}
              count={thread.cards.length}
              disabled={!!active || busy}
            />
          }
        />
      )}
      {proposal.overlay}
    </TooltipProvider>
  );
}
