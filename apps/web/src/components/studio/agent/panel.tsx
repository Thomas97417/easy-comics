import { useRef, useState } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import { useConvexAuth, useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { toast } from "sonner";
import { ZodError } from "zod";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { contextSchema } from "@my-better-t-app/backend/agent/commands";
import { OpenRouterConnect } from "@/components/openrouter-connect";
import { buttonVariants } from "@/components/ui/button";
import { comicActionMessage } from "@/lib/comic/cloud";
import { compose } from "@/lib/comic/agent/compose";
import { readProject } from "@/lib/comic/agent/project";
import { uploadReference } from "@/lib/comic/agent/files";
import { Composer } from "./composer";
import { Messages, Welcome } from "./messages";
import { Options } from "./options";
import { References } from "./references";
import { useProposal } from "./use-proposal";
import type { AgentProps, Conversation } from "./types";

export default function AgentPanel(props: AgentProps) {
  const { editor } = props;
  const { isLoading, isAuthenticated } = useConvexAuth();
  const returnTo = useLocation({ select: (l) => l.href });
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
    return (
      <p role="status" className="p-4 text-xs">
        Chargement de la conversation…
      </p>
    );
  }
  if (!isAuthenticated || !thread || !user || !connection) {
    return (
      <>
        <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto p-4">
          <Welcome />
          <p className="mb-3 text-center text-xs leading-5 text-muted-foreground">
            Connectez-vous à Easy Comics pour utiliser votre compte OpenRouter et retrouver la conversation de
            ce projet.
          </p>
          <Link to="/sign-in" search={{ retour: returnTo }} className={buttonVariants() + " rounded-lg!"}>
            Se connecter
          </Link>
        </div>
        <Composer editor={editor} disabled />
      </>
    );
  }
  const loadEarlier = status === "CanLoadMore" ? () => loadMore(10) : undefined;
  return (
    <Chat
      key={user._id}
      {...props}
      thread={{ ...thread, turns: [...results].reverse(), loadEarlier }}
      connected={connection.connected}
    />
  );
}

function Chat({ thread, connected, ...props }: AgentProps & { thread: Conversation; connected: boolean }) {
  const { editor, visible } = props;
  const { draftKey, comic, page, selectedLayers } = editor;
  const [cards, setCards] = useState(false);
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const active = thread.turns.find((t) => t._id === thread.active);
  const proposal = useProposal(props, active);
  const send = useMutation(api.agent.turns.send);
  const selectedImages = selectedLayers.filter((layer) => layer.kind === "image").slice(0, 4);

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
  async function submit(text: string, files: File[]) {
    const ok = await run(async () => {
      const requestId = crypto.randomUUID();
      const context = contextSchema.parse(readProject(comic, page, editor.selectedEntryIds));
      proposal.origin.current = { requestId, comic, revision: editor.cloud?.revision };
      const attachments = await Promise.all(files.map((file) => uploadReference(draftKey, file)));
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
        attachments,
        sources,
        revisionOf: active?.status === "approval" ? active._id : undefined,
      });
    });
    return !!ok;
  }
  return (
    <>
      <Options
        draftKey={draftKey}
        settings={thread.settings}
        openCards={() => setCards(true)}
        count={thread.cards.length}
        active={!!active}
      />
      <Messages
        draftKey={draftKey}
        turns={thread.turns}
        loadEarlier={thread.loadEarlier}
        active={active}
        visible={visible}
        busy={busy}
        connected={connected}
        run={run}
        proposal={proposal}
        check={(plan) => {
          if (active) compose(comic, active.scope, plan, new Map(), true);
        }}
      />
      {!connected && (
        <div className="grid justify-items-center gap-2 px-4 pb-4 text-center text-xs leading-5 text-muted-foreground">
          <p>
            Les messages et les images utilisent vos crédits OpenRouter. Votre clé est chiffrée sur le
            serveur.
          </p>
          <OpenRouterConnect />
        </div>
      )}
      <Composer
        editor={editor}
        disabled={!connected}
        busy={busy}
        active={!!active}
        revising={active?.status === "approval"}
        reuseAttachments={active?.status === "approval" && active.attachments.length > 0}
        submit={submit}
      />
      {cards && (
        <References
          draftKey={draftKey}
          cards={thread.cards}
          selection={selectedImages[0]?.source}
          close={() => setCards(false)}
        />
      )}
      {proposal.overlay}
    </>
  );
}
