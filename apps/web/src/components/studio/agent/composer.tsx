import { useId, useRef, useState, type ReactNode } from "react";
import { maxAgentAttachments } from "@my-better-t-app/backend/agent/commands";
import { maxDictationSeconds } from "@my-better-t-app/backend/agent/dictation";
import {
  annotationSources, maxAnnotatedPlans, maxRequestLength, requestLength,
} from "@my-better-t-app/backend/agent/annotations";
import { providerNames, type AgentProvider, type AgentRole } from "@my-better-t-app/backend/agent/models";
import { Checkbox } from "@/components/ui/checkbox";
import { toast } from "@/components/ui/toast";
import type { ComicPage } from "@/lib/comic/model";
import type { Memory, Story } from "@/lib/comic/agent/narrative";
import { ChatCosts, SendButton } from "./composer-actions";
import { ComposerContext } from "./composer-context";
import { DictationBar, DictationButton } from "./dictation/controls";
import { useDictation, type Dictation } from "./dictation/use-dictation";
import { AttachmentList, AttachmentMenu } from "./attachments";
import { MessageField } from "./message-field";
import { MessageAnnotations } from "./message-annotations";
import type { StoryboardDraft } from "./use-storyboard-draft";
import { NarrativeMemory } from "./narrative-memory";
import { RolePicker } from "./role-picker";
import { PromptMenu, PromptStarters } from "./prompt-starters";
import type { api } from "@my-better-t-app/backend/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import type { AgentProps, ComposerAttachment } from "./types";

type Props = Pick<AgentProps, "editor"> & {
  previous?: FunctionReturnType<typeof api.comicSeries.previousEpisodes>;
  connected: boolean;
  dictation: Dictation;
  story: Story;
  memory: Memory;
  includeMemory?: boolean;
  onMemoryChange: (enabled: boolean) => void;
  empty: boolean;
  referencesOpen: boolean;
  selectedImageCount: number;
  active?: boolean;
  chatProvider: AgentProvider;
  role: AgentRole;
  chooseRole: (role: AgentRole) => void;
  needsConnection: boolean;
  exhausted?: boolean;
  draft?: StoryboardDraft;
  reuseAttachments?: boolean;
  busy?: boolean;
  stop?: () => void;
  submit: (text: string, attachments: ComposerAttachment[], includeMemory: boolean, includeSeries?: boolean) => Promise<boolean>;
  options: ReactNode;
};

export function Composer({
  editor, previous,
  connected,
  dictation,
  story,
  memory,
  includeMemory = true,
  onMemoryChange,
  empty,
  referencesOpen,
  selectedImageCount,
  active,
  chatProvider,
  role,
  chooseRole,
  needsConnection,
  exhausted,
  draft,
  reuseAttachments,
  busy,
  stop,
  submit,
  options,
}: Props) {
  const [text, setText] = useState("");
  const [shareSeries, setShareSeries] = useState(false);
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  const defaultField = useRef<HTMLTextAreaElement>(null);
  const field = draft?.field ?? defaultField;
  const revising = !!draft?.revisionOf;
  const contextId = useId();
  const referenceId = contextId + "-reference";
  const { selectedEntries, page } = editor;
  const hasSelection = selectedEntries.length > 0;
  const canShare = previous && !revising && (!previous.image || attachments.length < maxAgentAttachments);
  const reusing = reuseAttachments && attachments.length === 0;
  const excess = requestLength(text, draft?.notes) - maxRequestLength;
  const tooManyPlans = annotationSources(draft?.notes).size > maxAnnotatedPlans;
  const voice = useDictation(dictation, editor.draftKey, (transcript) => {
    setText((current) => current && !/\s$/.test(current) ? current + " " + transcript : current + transcript);
    field.current?.focus({ preventScroll: true });
  });
  const canSend = !voice.state && !needsConnection && !exhausted && !busy && !stop && (!active || revising) && !draft?.invalid
    && !tooManyPlans && excess <= 0 && !!(text.trim() || draft?.notes.length);
  const disabled = stop ? busy : !canSend;

  function choose(prompt: string) {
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
          role={role}
          hasSelection={hasSelection}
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
          try {
            const sent = canShare && shareSeries ? await submit(text.trim(), attachments, includeMemory, true)
              : await submit(text.trim(), attachments, includeMemory);
            if (!sent) return;
            setShareSeries(false);
            setText((current) => (current === text ? "" : current));
            setAttachments([]);
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Erreur lors de l’envoi.");
          }
        }}
      >
        <ComposerContext
          editor={editor}
          id={contextId}
          referenceId={referenceId}
          selectedImageCount={selectedImageCount}
          rolePicker={connected && <RolePicker role={role} disabled={!!active || !!busy} choose={chooseRole} />}
          removeReference={() => {
            editor.selectLayer(null);
            field.current?.focus({ preventScroll: true });
          }}
        >
          {previous && !revising && (
            <label className="flex items-center">
              <span className="min-w-0 flex-1 border-r px-2.5 py-1.5">
                <span className="block truncate font-medium" title={previous.series}>Joindre à l’agent · {previous.series}</span>
                <span className="block text-[11px] text-muted-foreground">
                  {[previous.notes && "Fiche privée", previous.episodes.length > 0 && "Résumés (" + previous.episodes.length + ")",
                    previous.image && "Dernière image"].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="grid w-14 shrink-0 place-items-center">
                <Checkbox checked={!!canShare && shareSeries}
                  disabled={!canShare || busy} onCheckedChange={setShareSeries} />
              </span>
            </label>
          )}
          {memory && (
            <NarrativeMemory
              key={page.id}
              draftKey={editor.draftKey}
              story={story}
              memory={memory}
              enabled={includeMemory}
              onEnabledChange={onMemoryChange}
              busy={busy}
            />
          )}
        </ComposerContext>
        <div className="flex min-h-20 flex-col overflow-y-auto rounded-xl border border-input bg-background transition-colors focus-within:border-foreground/50 [scrollbar-width:thin]">
          <div className="shrink-0">
            {!!draft?.notes.length && <MessageAnnotations notes={draft.notes} draft={draft} />}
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
            {tooManyPlans && (
              <p role="alert" className="px-3 pt-2 text-xs text-destructive">
                Limitez les annotations à quatre découpages par message.
              </p>
            )}
            {excess > 0 && (
              <p role="alert" className="px-3 pt-2 text-xs text-destructive">
                Raccourcissez le message ou les annotations de {excess} caractères.
              </p>
            )}
            {draft?.invalid && (
              <p role="alert" className="px-3 pt-2 text-xs text-destructive">Complétez les champs vides du découpage.</p>
            )}
            <AttachmentList attachments={attachments} busy={busy} remove={removeAttachment} />
            {reusing && (
              <p className="px-3 pt-2 text-[11px] leading-4 text-muted-foreground">
                Les pièces jointes du découpage précédent seront réutilisées.
              </p>
            )}
          </div>
          <MessageField
            ref={field}
            contextId={hasSelection ? `${contextId} ${referenceId}` : contextId}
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
                {connected ? (
                  <>
                    <AttachmentMenu
                      pages={editor.comic.pages}
                      attachments={attachments}
                      busy={busy}
                      addImages={addImages}
                      addPage={addPage}
                    />
                    {!empty && !revising && (
                      <PromptMenu role={role} hasSelection={hasSelection} busy={busy} choose={choose} field={field} />
                    )}
                    {options}
                  </>
                ) : (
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
            provider={chatProvider}
            dictationProvider={dictation.provider}
            includesMemory={!!memory && includeMemory && story.length > 0}
            selectedImages={selectedImageCount}
          />
        )}
      </form>
    </>
  );
}
