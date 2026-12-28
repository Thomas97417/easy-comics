import { useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { requestWithAnnotations } from "@my-better-t-app/backend/agent/annotations";
import { maxAgentAttachments } from "@my-better-t-app/backend/agent/commands";
import { maxDictationSeconds } from "@my-better-t-app/backend/agent/dictation";
import { annotationError } from "@/lib/comic/agent/annotations";
import type { studioRequest } from "@/lib/comic/agent/studio-annotations";
import { providerNames, type AgentProvider } from "@my-better-t-app/backend/agent/models";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { ComicPage, LayerEntry } from "@/lib/comic/model";
import { StoryStudio } from "../script/story-studio";
import { ChatCosts, SendButton } from "./composer-actions";
import { ComposerContext } from "./composer-context";
import { DictationBar, DictationButton } from "./dictation/controls";
import { useDictation, type Dictation } from "./dictation/use-dictation";
import { AttachmentList, AttachmentMenu } from "./attachments";
import { MessageField } from "./message-field";
import { MessageAnnotations } from "./message-annotations";
import type { StoryboardDraft } from "./use-storyboard-draft";
import type { DraftGallery } from "./use-draft-images";
import { promptExamples } from "./prompt-examples";
import { PromptMenu, PromptStarters } from "./prompt-starters";
import type { PreviousEpisodes, ReferenceSources } from "./reference-preview";
import type { AgentProps, ComposerAttachment } from "./types";

type Props = Pick<AgentProps, "editor"> & {
  references?: ReferenceSources;
  receivePrompt?: boolean;
  previous?: PreviousEpisodes;
  connected: boolean;
  dictation: Dictation;
  empty: boolean;
  active?: boolean;
  chatProvider: AgentProvider;
  director?: boolean;
  needsConnection: boolean;
  exhausted?: boolean;
  draft?: StoryboardDraft;
  studio?: ReturnType<typeof studioRequest>;
  gallery: DraftGallery;
  attachSelection: (page: ComicPage, entries: LayerEntry[]) => void;
  reuseAttachments?: boolean;
  busy?: boolean;
  sending?: boolean;
  stop?: () => void;
  submit: (text: string, attachments: ComposerAttachment[], includeMemory: boolean, includeSeries?: boolean) => Promise<boolean>;
  options: ReactNode;
};

export function Composer({
  editor, previous,
  references, receivePrompt,
  connected,
  dictation,
  empty,
  active,
  chatProvider,
  director,
  needsConnection,
  exhausted,
  draft,
  studio,
  gallery,
  attachSelection,
  reuseAttachments,
  busy,
  sending,
  stop,
  submit,
  options,
}: Props) {
  const [text, setText] = useState("");
  const [unsent, setUnsent] = useState("");
  const [recapSeries, setRecapSeries] = useState<string>();
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  const defaultField = useRef<HTMLTextAreaElement>(null);
  const field = draft?.field ?? defaultField;
  const author = useContext(StoryStudio);
  const received = useRef<object | undefined>(undefined);
  useEffect(() => {
    const prompt = author?.prompt;
    if (!prompt || !receivePrompt || received.current === prompt) return;
    received.current = prompt;
    setText(current => [current, prompt.text].filter(Boolean).join("\n"));
    author.clearPrompt();
    field.current?.focus();
  }, [author, field, receivePrompt]);
  const revising = !!draft?.revisionOf;
  const contextId = useId();
  const page = studio?.page ?? editor.page;
  const selectedEntries = page === editor.page ? editor.selectedEntries : [];
  const examples = promptExamples(selectedEntries, editor.canEditSelection, !!draft?.notes.length,
    references?.sharing.editable, references?.sharing.canGroup);
  const includeMemory = references?.includeMemory ?? true;
  const attached = attachments.length + (references?.extraImages ?? 0);
  const canShare = !!previous && !revising && (!previous.image || attached < maxAgentAttachments);
  const shareSeries = canShare && !!recapSeries && references?.series?.id === recapSeries;
  const reusing = reuseAttachments && attached === 0;
  const issue = studio?.issue ?? annotationError(text, draft?.notes, draft?.invalid);
  const voice = useDictation(dictation, editor.draftKey, field, setText);
  const canSend = !voice.state && !needsConnection && !exhausted && !busy && !stop && (!active || revising)
    && !issue && !!(text.trim() || draft?.notes.length);
  const disabled = stop ? busy : !canSend;

  function choose(prompt: string) {
    if (!draft?.notes.length && selectedEntries.length) attachSelection(page, selectedEntries);
    setText((current) => (current ? current + "\n" + prompt : prompt));
  }

  function addImages(files: File[]) {
    if (attachments.length + files.length > maxAgentAttachments) {
      toast.error("Quatre pièces jointes maximum.");
      return;
    }
    const images = files.map((file) => ({ kind: "image" as const, file }));
    setAttachments((current) => [...current, ...images].slice(0, maxAgentAttachments));
  }

  function addPage(page: ComicPage) {
    setAttachments((current) => {
      if (current.length >= maxAgentAttachments || current.some((item) => item.kind === "page" && item.page.id === page.id))
        return current;
      return [...current, { kind: "page", page }];
    });
  }

  function removeAttachment(index: number) {
    setAttachments((current) => current.filter((_, position) => position !== index));
  }

  return (
    <>
      {connected && empty && (
        <PromptStarters project={editor.comic.title}
          examples={examples}
          busy={busy}
          choose={(prompt) => {
            choose(prompt);
            field.current?.focus();
          }}
        />
      )}
      <form
        aria-label={revising ? "Réviser le découpage" : "Écrire à l’agent"}
        className="z-10 mx-auto flex max-h-[clamp(65%,23rem,85%)] w-full max-w-3xl shrink-0 flex-col overflow-y-auto overscroll-contain px-3 pt-2 pb-3 [scrollbar-width:thin] @min-[500px]/chat:px-5 @min-[500px]/chat:pb-5"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!canSend) return;
          const input = field.current;
          setText("");
          let sent = false;
          try {
            sent = shareSeries ? await submit(text.trim(), attachments, includeMemory, true)
              : await submit(text.trim(), attachments, includeMemory);
            if (!sent) return;
            setUnsent("");
            setRecapSeries(undefined);
            setAttachments([]);
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Erreur lors de l’envoi.");
          } finally {
            // Keep the failed request separate if the next draft is already underway.
            if (!sent && text) {
              if (input?.value && input.value !== text) setUnsent(text);
              else setText(text);
            }
          }
        }}
      >
        {references ? <ComposerContext id={contextId} preview={{
          ...references, busy, pageName: page.name,
          request: requestWithAnnotations(text.trim(), draft?.notes),
          annotationCount: draft?.notes.length ?? 0,
          plan: references.sharing.read(text.trim()),
          files: [
            ...attachments.map(item => item.kind === "page" ? item.page.name : item.file.name),
            ...(gallery?.items.map(item => item.title) ?? []),
            ...(reusing ? ["Pièces jointes du découpage précédent"] : []),
          ],
          recap: previous && !revising ? {
            previous, enabled: shareSeries, available: canShare,
            onChange: enabled => setRecapSeries(enabled ? references.series?.id : undefined),
          } : undefined,
        }} /> : <span id={contextId} className="sr-only">{page.name}</span>}
        <div className="flex min-h-24 flex-col overflow-y-auto rounded-[20px] border border-border bg-muted/60 shadow-sm transition-colors focus-within:border-foreground/40 dark:bg-muted [scrollbar-width:thin]">
          {!sending && <div className="min-h-0 overflow-y-auto overscroll-contain [scrollbar-width:thin]">
            {unsent && (
              <div className="px-3 pt-2 text-xs">
                <p className="line-clamp-2 whitespace-pre-wrap text-muted-foreground">{unsent}</p>
                <Button type="button" variant="link" size="sm" className="h-auto p-0 text-xs" onClick={() => {
                  setText((current) => current ? unsent + "\n" + current : unsent);
                  setUnsent("");
                  field.current?.focus();
                }}>
                  Insérer le message non envoyé
                </Button>
              </div>
            )}
            {!!draft?.notes.length && <MessageAnnotations notes={draft.notes} draft={draft} />}
            {studio?.notice && <p className="px-3 pt-2 text-[11px] leading-4 text-muted-foreground">{studio.notice}</p>}
            {draft?.revisingPreview && (
              <p className="px-3 pt-2 text-[11px] leading-4 text-muted-foreground">
                L’envoi remplacera l’aperçu en cours. Les illustrations resteront dans le chat.
              </p>
            )}
            {!!draft?.notes.length && active && !revising && !stop && (
              <p className="px-3 pt-2 text-[11px] leading-4 text-muted-foreground">
                Terminez la proposition en cours avant d’envoyer vos annotations.
              </p>
            )}
            {issue && <p role="alert" className="px-3 pt-2 text-xs text-destructive">{issue}</p>}
            {gallery?.notice && <p role="status" className="px-3 pt-2 text-[11px] text-muted-foreground">{gallery.notice}</p>}
            <AttachmentList attachments={attachments} gallery={gallery} busy={busy} remove={removeAttachment} />
            {reusing && (
              <p className="px-3 pt-2 text-[11px] leading-4 text-muted-foreground">
                Les pièces jointes du découpage précédent seront réutilisées.
              </p>
            )}
          </div>}
          <MessageField
            ref={field}
            contextId={contextId}
            revising={revising}
            canSend={canSend}
            text={text}
            onChange={setText}
          />
          <div className="@container flex shrink-0 items-center gap-0.5 pr-2 pb-1.5 pl-1.5">
            {voice.state ? (
              <DictationBar state={voice.state} cancel={voice.cancel} />
            ) : (
              <>
                {connected && (
                  <>
                    <AttachmentMenu
                      pages={editor.comic.pages}
                      attachments={attachments}
                      busy={busy}
                      addImages={addImages}
                      addPage={addPage}
                    />
                    {!empty && !revising && (
                      <PromptMenu examples={examples} busy={busy} choose={choose} field={field} />
                    )}
                  </>
                )}
                {options}
                {!connected && (
                  <span className="mr-auto pl-1.5 text-xs text-muted-foreground">Dictée du navigateur</span>
                )}
                <DictationButton
                  provider={dictation.provider}
                  disconnected={dictation.disconnected}
                  start={voice.start}
                  disabled={busy || !!stop}
                />
                <SendButton stop={stop} busy={busy} disabled={disabled} />
              </>
            )}
          </div>
        </div>
        {voice.state ? (
          <p className="mt-2 text-[11px] leading-4 text-muted-foreground">
            {dictation.provider
              ? "Dictée via " + providerNames[dictation.provider] + " · Facturation séparée"
              : "Dictée du navigateur"} · {maxDictationSeconds / 60} min max.
          </p>
        ) : needsConnection ? (
          <p className="mt-2 text-[11px] leading-4 text-muted-foreground">
            Connectez {connected ? providerNames[chatProvider] : "un fournisseur IA"} pour envoyer le message.
          </p>
        ) : (
          <ChatCosts
            director={director}
            provider={chatProvider}
            dictationProvider={dictation.provider}
            includesMemory={includeMemory && !!references?.story.length}
          />
        )}
      </form>
    </>
  );
}
