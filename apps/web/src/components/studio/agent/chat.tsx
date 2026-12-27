import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { useAction, useMutation, useQuery } from "convex/react";
import { ZodError } from "zod";
import { api } from "@my-better-t-app/backend/convex/_generated/api";
import { requestWithAnnotations } from "@my-better-t-app/backend/agent/annotations";
import { contextSchema, maxAgentAttachments } from "@my-better-t-app/backend/agent/commands";
import { resolveDictation } from "@my-better-t-app/backend/agent/dictation";
import { providerForModel, studioOnly, type AgentOptions, type ProviderConnections } from "@my-better-t-app/backend/agent/models";
import { TooltipProvider } from "@/components/ui/tooltip";
import { toast } from "@/components/ui/toast";
import { comicActionMessage } from "@/lib/comic/cloud";
import { compose } from "@/lib/comic/agent/compose";
import { insufficientQuota } from "@/lib/comic/agent/limits";
import { annotationError } from "@/lib/comic/agent/annotations";
import { draftImageInputs } from "@/lib/comic/agent/annotation-images";
import { studioRequest } from "@/lib/comic/agent/studio-annotations";
import type { ComicPage } from "@/lib/comic/model";
import { readProject } from "@/lib/comic/agent/project";
import { prepareNarrative, storyPages } from "@/lib/comic/agent/narrative";
import { uploadPageReference, uploadReference, type FileId } from "@/lib/comic/agent/files";
import { BillingContext } from "@/components/subscription/access";
import { SubscriptionAccess } from "./subscription-access";
import { Composer } from "./composer";
import { usePlanSharing } from "../script/agent-context";
import { StoryStudio } from "../script/story-studio";
import type { PendingMessage } from "./message-exchange";
import { Messages } from "./messages";
import { ApplicationMode } from "./application-mode";
import { ModelMenu } from "./model-menu";
import { useAgentSettings } from "./use-agent-settings";
import { useConversationCards } from "./use-conversation-cards";
import { AgentSetup } from "./setup";
import { useProposal } from "./use-proposal";
import { useStoryboardDraft } from "./use-storyboard-draft";
import { useDraftImages } from "./use-draft-images";
import { StudioAnnotations } from "./annotations/studio";
import type { AgentProps, ComposerAttachment, Conversation, ConversationKey, OpenConnections } from "./types";

export type ChatProps = AgentProps & {
  conversationKey: ConversationKey;
  conversationTitle: string;
  onDraftSettings?: (settings: AgentOptions) => void;
  selected: boolean;
  claimCommit: () => boolean;
  connections: ProviderConnections;
  openConnections: OpenConnections;
};

export function Chat({ thread, connections, conversationKey, onDraftSettings, openConnections, ...props }: ChatProps & { thread: Conversation }) {
  const { editor, visible } = props;
  const { draftKey, comic, page, selectedLayers } = editor;
  const referencing = !!useContext(StoryStudio)?.references && props.selected;
  const [busy, setBusy] = useState(false);
  const pending = useRef(false);
  const [outgoing, setOutgoing] = useState<PendingMessage>();
  // The subscription can publish the saved turn before the mutation promise settles.
  const preview = outgoing && !thread.turns.some((turn) => turn.requestId === outgoing.requestId) ? outgoing : undefined;
  const empty = !thread.turns.length && !preview;
  const active = thread.turns.find((t) => t._id === thread.active);
  const proposal = useProposal(props, thread.archived ? undefined : active);
  // An archived result must not apply itself to the canvas, even when restored.
  useEffect(() => {
    if (thread.archived) proposal.origin.current = null;
  }, [thread.archived, proposal.origin]);
  const transcribe = useAction(api.agent.dictation.transcribe);
  const send = useMutation(api.agent.turns.send);
  const pause = useMutation(api.agent.steps.pause);
  const pauseDirector = useMutation(api.agent.director.pause);
  const replay = useMutation(api.agent.director.replay);
  const chatProvider = providerForModel(thread.settings.chatModel);
  const connected = Object.values(connections).some(Boolean);
  const { provider, disconnected } = resolveDictation(thread.settings, connections);
  const microphone = useRef<AbortController | null>(null);
  const dictation = { provider, disconnected, transcribe, visible, draftKey, microphone };
  // The canvas can open the review dialog while the chat panel is collapsed.
  const draft = useStoryboardDraft(active, busy, {
    ...dictation, visible: visible || !!(props.selected && proposal.review?.open),
  });
  const studio = useMemo(() => studioRequest(comic, page, draft.notes, thread.turns), [comic, page, draft.notes, thread.turns]);
  const pictures = useDraftImages(draftKey, studio.images);
  const chatInputs = draftImageInputs(studio.page, pictures.chat.images);
  const wholeChapter = !!thread.supportsChapterMemory;
  const story = useMemo(() => storyPages(comic, studio.page.id, wholeChapter), [comic, studio.page.id, wholeChapter]);
  const change = useAgentSettings(draftKey, conversationKey, thread.settings, onDraftSettings);
  const seriesId = thread.series?.id;
  const sharing = usePlanSharing(comic, studio.page, draft.notes, thread, change);
  const previous = useQuery(api.comicSeries.previousEpisodes, connected && (visible || referencing) && seriesId
    ? { seriesId, draftKey } : "skip");
  const chatConnected = connections[chatProvider];
  const subscription = useContext(BillingContext)?.subscription;
  const exhausted = insufficientQuota(subscription, thread.settings.chatModel) ||
    (subscription?.tier === "pro" && studioOnly(thread.settings.chatModel));
  const includeMemory = thread.settings.includeMemory ?? true;
  const references = useConversationCards(draftKey, conversationKey, thread.cards, !!onDraftSettings, seriesId);
  const batch = {
    notes: draft.notes,
    gallery: pictures.batch,
    notice: studio.notice,
    issue: studio.issue ?? annotationError("", draft.notes, draft.invalid)
      ?? (!chatConnected ? "Connectez le modèle de chat pour envoyer vos annotations."
        : exhausted ? "Le modèle de chat est indisponible avec votre abonnement actuel."
        : proposal.working || thread.active !== draft.revisionOf ? "Terminez la demande en cours avant l’envoi."
        : undefined),
    // Text and attachments in the chat may belong to a different request.
    send: () => submit("", [], includeMemory, false, "annotations"),
  };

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
      setOutgoing(undefined);
      setBusy(false);
    }
  }
  async function submit(
    text: string, attachments: ComposerAttachment[], includeMemory: boolean, includeSeries?: boolean,
    from: "chat" | "annotations" = "chat",
  ) {
    const ok = await run(async () => {
      const requestId = crypto.randomUUID();
      const recap = includeSeries && previous;
      const gallery = from === "chat" ? pictures.chat : pictures.batch;
      const storyInput = from === "chat" ? sharing.read(text) : undefined;
      const message = text + (storyInput?.suffix ?? "");
      setOutgoing({ requestId, text: message, annotations: studio.annotations, attachments, gallery });
      const inputs = from === "chat" ? chatInputs : draftImageInputs(studio.page, gallery.images);
      if (attachments.length + inputs.attachments.length + Number(!!(recap && recap.image)) > maxAgentAttachments)
        throw new Error("Quatre pièces jointes maximum, y compris les images d’une autre page.");
      const context = contextSchema.parse({
        ...readProject(comic, studio.page, inputs.selected,
          !!thread.supportsPageSettings, !!thread.supportsBubbleSettings),
        ...(recap && { previousEpisodes: recap.episodes }),
        ...(wholeChapter && includeMemory && thread.memory && {
          memoryScope: "chapter", chapterNumber: sharing.chapterNumber,
        }),
        storyPlan: storyInput?.context,
      });
      if (context.storyPlan && JSON.stringify(context).length > 100_000)
        throw new Error("Contexte trop long. Désactivez les extraits dans Références IA ou simplifiez la page.");
      proposal.origin.current = { requestId, comic, revision: editor.cloud?.revision };
      const uploaded: { file: FileId; page?: ComicPage; pageName?: string }[] = await Promise.all(
        [...attachments, ...inputs.attachments].map(async (item) => {
          if ("source" in item) return { file: await uploadReference(draftKey, item.source) };
          if (item.kind === "image") return { file: await uploadReference(draftKey, item.file) };
          return {
            file: await uploadPageReference(draftKey, item.page),
            page: item.page,
            pageName: item.page.name.trim().slice(0, 200) || "Planche",
          };
        }),
      );
      if (recap && recap.image) {
        const response = await fetch(recap.image);
        if (!response.ok) throw new Error("Impossible de charger la fin du chapitre précédent.");
        const file = await uploadReference(draftKey, await response.blob());
        uploaded.push({ file, pageName: "Fin du chapitre précédent" });
      }
      const referencePages = uploaded.flatMap(({ file, pageName }) => pageName ? [{ file, name: pageName }] : []);
      const narrative = includeMemory && thread.memory
        ? await prepareNarrative(
            story, thread.memory,
            new Map(uploaded.flatMap(({ file, page }) => page ? [[page, file] as const] : [])),
            (previous) => uploadPageReference(draftKey, previous),
            requestWithAnnotations(text, draft.notes),
          )
        : undefined;
      // Only live images on the editable page may be reused for a retouch.
      const [sources, annotationImages] = await Promise.all([
        Promise.all(inputs.sources.map(async (image) => ({
          layerId: image.id, file: await uploadReference(draftKey, image.source),
        }))),
        Promise.all(inputs.annotations.map(async (ref) => ({
          index: ref.index, file: "file" in ref ? ref.file : await uploadReference(draftKey, ref.image.source),
        }))),
      ]);
      await send({
        draftKey,
        seriesId,
        conversationKey,
        requestId,
        initialSettings: onDraftSettings ? thread.settings : undefined,
        initialDisabledCardIds: references.initialDisabledCardIds,
        expectedCardIds: references.expectedCardIds,
        expectedModels: {
          chatModel: thread.settings.chatModel, imageModel: thread.settings.imageModel,
          director: !!thread.settings.director,
        },
        text: message,
        context: JSON.stringify(context),
        workspace: from === "chat" ? sharing.workspace() : undefined,
        narrative,
        attachments: uploaded.map(({ file }) => file),
        referencePages: referencePages.length ? referencePages : undefined,
        sources,
        annotationImages: annotationImages.length ? annotationImages : undefined,
        revisionOf: draft.revisionOf,
        annotations: studio.annotations,
        changes: draft.edits.length ? draft.edits : undefined,
      });
    });
    if (ok) {
      if (from === "chat") pictures.clear();
      draft.clear();
    }
    return !!ok;
  }

  return (
    <TooltipProvider delay={300}>
      {props.selected && <StudioAnnotations draft={{ ...draft, batch }} />}
      <SubscriptionAccess connections={connections} settings={thread.settings} change={change}
        openConnections={openConnections} disabled={proposal.working || busy} />
      {!chatConnected && (
        <AgentSetup
          mode={connected || thread.turns.length ? "reconnect" : "connect"}
          provider={chatProvider}
          canChooseModel={connected && !active}
          openConnections={openConnections}
        />
      )}
      {!empty && (
        <Messages
          draftKey={draftKey}
          archived={thread.archived}
          storyEnabled={thread.settings.includeStoryPlan !== false}
          pending={preview}
          replay={!active && thread.settings.director && chatConnected
            ? source => run(() => replay({ draftKey, conversationKey, source })) : undefined}
          pages={comic.pages}
          webtoon={comic.webtoon}
          turns={thread.turns}
          loadEarlier={thread.loadEarlier}
          loadingEarlier={thread.loadingEarlier}
          active={active}
          draft={{ ...draft, batch }}
          visible={visible}
          busy={busy}
          connections={connections}
          openConnections={openConnections}
          run={run}
          proposal={proposal}
          check={(plan) => {
            if (active) compose(comic, active.scope, plan, new Map(), true);
          }}
        />
      )}
      <Composer
        editor={editor}
        references={{
          selected: props.selected, title: props.conversationTitle, draftKey, series: thread.series,
          guide: references.guide, cards: references.cards, activeCards: references.activeCards, onCardChange: references.setEnabled,
          selection: selectedLayers.find(layer => layer.kind === "image")?.source,
          story, wholeChapter, memory: thread.memory, includeMemory, onMemoryChange: includeMemory => change({ includeMemory }),
          sharing, extraImages: chatInputs.attachments.length,
        }}
        receivePrompt={!!props.selected && visible}
        previous={previous}
        connected={connected}
        dictation={dictation}
        draft={draft.id || draft.notes.length ? draft : undefined}
        studio={studio}
        gallery={pictures.chat}
        attachSelection={pictures.attach}
        empty={empty}
        sending={!!outgoing}
        busy={busy || !!active?.pauseRequested}
        active={!!thread.active}
        chatProvider={chatProvider}
        director={thread.settings.director}
        needsConnection={!chatConnected}
        exhausted={exhausted}
        reuseAttachments={!!draft.revisionOf && !!active?.attachments.length}
        submit={submit}
        stop={active?.status === "planning" && !thread.archived
          ? () => run(() => pause({ id: active._id }))
          : active?.status === "ready" && proposal.director.pending && !thread.archived
          ? () => run(() => pauseDirector({ id: active._id }))
          : proposal.working ? () => run(proposal.dismiss) : undefined}
        options={connected && <>
          <ModelMenu settings={thread.settings} change={change} connections={connections}
            openConnections={openConnections} disabled={proposal.working || busy} />
          <ApplicationMode direct={thread.settings.direct} disabled={proposal.working || busy}
            onChange={direct => change({ direct })} director={thread.settings.director}
            setDirector={director => change({ director })} />
        </>}
      />
    </TooltipProvider>
  );
}
