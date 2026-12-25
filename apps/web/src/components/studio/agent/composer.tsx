import { useContext, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { SharedPlan, type Sharing } from "../script/agent-context";
import { StoryStudio } from "../script/story-studio";
import { maxAgentAttachments } from "@my-better-t-app/backend/agent/commands";
import { maxDictationSeconds } from "@my-better-t-app/backend/agent/dictation";
import { annotationError } from "@/lib/comic/agent/annotations";
import type { studioRequest } from "@/lib/comic/agent/studio-annotations";
import { providerNames, type AgentProvider } from "@my-better-t-app/backend/agent/models";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/components/ui/toast";
import type { ComicPage, LayerEntry } from "@/lib/comic/model";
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
import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import type { AgentProps, ComposerAttachment } from "./types";

type Props = Pick<AgentProps, "editor"> & {
  sharing?: Sharing;
  receivePrompt?: boolean;
  previous?: FunctionReturnType<typeof api.comicSeries.previousEpisodes>;
  connected: boolean;
  dictation: Dictation;
  hasStory: boolean;
  includeMemory?: boolean;
  empty: boolean;
  referencesOpen: boolean;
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
  sharing, receivePrompt,
  connected,
  dictation,
  hasStory,
  includeMemory = true,
  empty,
  referencesOpen,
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
  const [shareSeries, setShareSeries] = useState(false);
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
  const examples = promptExamples(selectedEntries, editor.canEditSelection, !!draft?.notes.length);
  const canShare = previous && !revising && (!previous.image || attachments.length < maxAgentAttachments);
  const reusing = reuseAttachments && attachments.length === 0;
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
      {connected && empty && !referencesOpen && (
        <PromptStarters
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
        className="z-10 flex max-h-[65%] shrink-0 flex-col overflow-y-auto overscroll-contain border-t bg-card p-3 [scrollbar-width:thin]"
        onSubmit={async (event) => {
          event.preventDefault();
          if (!canSend) return;
          const input = field.current;
          setText("");
          let sent = false;
          try {
            sent = canShare && shareSeries ? await submit(text.trim(), attachments, includeMemory, true)
              : await submit(text.trim(), attachments, includeMemory);
            if (!sent) return;
            setUnsent("");
            setShareSeries(false);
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
        <ComposerContext id={contextId} pageName={page.name}>
          {sharing && <SharedPlan sharing={sharing} text={text} />}
          {previous && !revising && (
            <label className="flex items-center">
              <span className="min-w-0 flex-1 border-r px-2.5 py-1.5">
                <span className="block truncate font-medium" title={previous.series}>Joindre le récapitulatif</span>
                <span className="block text-[11px] text-muted-foreground">
                  {[previous.episodes.length > 0 && "Résumés (" + previous.episodes.length + ")",
                    previous.image && "Dernière image"].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="grid w-14 shrink-0 place-items-center">
                <Checkbox checked={!!canShare && shareSeries}
                  disabled={!canShare || busy} onCheckedChange={setShareSeries} />
              </span>
            </label>
          )}
        </ComposerContext>
        <div className="flex min-h-20 flex-col overflow-y-auto rounded-xl border border-input bg-background transition-colors focus-within:border-foreground/50 [scrollbar-width:thin]">
          {!sending && <div className="shrink-0">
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
            includesMemory={includeMemory && hasStory}
          />
        )}
      </form>
    </>
  );
}
