import { useId, useRef, useState, type ReactNode } from "react";
import { ArrowUp, ChevronDown, FileText, Info, LoaderCircle, Square, X } from "lucide-react";
import { maxAgentAttachments } from "@my-better-t-app/backend/agent/commands";
import {
  annotationSources, maxAnnotatedPlans, maxRequestLength, requestLength,
} from "@my-better-t-app/backend/agent/annotations";
import { maxPlanningCalls, providerNames, type AgentProvider, type AgentRole } from "@my-better-t-app/backend/agent/models";
import { Button } from "@/components/ui/button";
import { toast } from "@/components/ui/toast";
import type { ComicPage } from "@/lib/comic/model";
import type { Memory, Story } from "@/lib/comic/agent/narrative";
import { IconButton } from "../studio-controls";
import { ActionTooltip } from "./action-tooltip";
import { AttachmentList, AttachmentMenu } from "./attachments";
import { MessageField } from "./message-field";
import { MessageAnnotations } from "./message-annotations";
import type { StoryboardDraft } from "./use-storyboard-draft";
import { NarrativeMemory } from "./narrative-memory";
import { RolePicker } from "./role-picker";
import { PromptMenu, PromptStarters } from "./prompt-starters";
import type { AgentProps, ComposerAttachment } from "./types";

type Props = Pick<AgentProps, "editor"> & {
  story: Story;
  memory: Memory;
  empty: boolean;
  referencesOpen: boolean;
  active?: boolean;
  chatProvider: AgentProvider;
  role: AgentRole;
  chooseRole: (role: AgentRole) => void;
  needsConnection: boolean;
  draft?: StoryboardDraft;
  reuseAttachments?: boolean;
  busy?: boolean;
  stop?: () => void;
  submit: (text: string, attachments: ComposerAttachment[], includeMemory: boolean) => Promise<boolean>;
  options: ReactNode;
};

export function Composer({
  editor,
  story,
  memory,
  empty,
  referencesOpen,
  active,
  chatProvider,
  role,
  chooseRole,
  needsConnection,
  draft,
  reuseAttachments,
  busy,
  stop,
  submit,
  options,
}: Props) {
  const [text, setText] = useState("");
  const [includeMemory, setIncludeMemory] = useState(true);
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  const defaultField = useRef<HTMLTextAreaElement>(null);
  const field = draft?.field ?? defaultField;
  const revising = !!draft?.revisionOf;
  const contextId = useId();
  const { selectedEntries, selectedLayers, page } = editor;
  const selection = selectedEntries.map((entry) => entry.name).join(", ");
  const selectedImages = selectedLayers.filter((layer) => layer.kind === "image").length;
  const reusing = reuseAttachments && attachments.length === 0;
  const excess = requestLength(text, draft?.notes) - maxRequestLength;
  const tooManyPlans = annotationSources(draft?.notes).size > maxAnnotatedPlans;
  const canSend = !needsConnection && !busy && !stop && (!active || revising) && !draft?.invalid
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
      {empty && !referencesOpen && (
        <PromptStarters
          role={role}
          hasSelection={!!selection}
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
            if (!(await submit(text.trim(), attachments, includeMemory))) return;
            setIncludeMemory(true);
            setText((current) => (current === text ? "" : current));
            setAttachments([]);
          } catch (error) {
            toast.error(error instanceof Error ? error.message : "Erreur lors de l’envoi.");
          }
        }}
      >
        <div id={contextId} className="mb-2 flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground">
          <FileText aria-hidden="true" className="size-3.5 shrink-0" />
          <span className="min-w-0 truncate font-medium text-foreground" title={page.name}>
            {page.name}
          </span>
          {selection && (
            <>
              <span aria-hidden="true" className="text-muted-foreground">
                /
              </span>
              <span className="min-w-0 truncate" title={selection}>
                {selectedEntries.length > 1 ? selectedEntries.length + " calques" : selection}
              </span>
              <IconButton
                label="Désélectionner"
                className="size-6 shrink-0"
                onClick={() => editor.selectLayer(null)}
              >
                <X aria-hidden="true" />
              </IconButton>
            </>
          )}
          <RolePicker role={role} disabled={!!active || !!busy} choose={chooseRole} />
        </div>
        {memory && (
          <NarrativeMemory
            key={page.id}
            draftKey={editor.draftKey}
            story={story}
            memory={memory}
            enabled={includeMemory}
            onEnabledChange={setIncludeMemory}
            busy={busy}
          />
        )}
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
            contextId={contextId}
            revising={revising}
            canSend={canSend}
            text={text}
            onChange={setText}
          />
          <div className="flex shrink-0 items-center gap-0.5 pr-2 pb-1.5 pl-1.5">
            <AttachmentMenu
              pages={editor.comic.pages}
              attachments={attachments}
              busy={busy}
              addImages={addImages}
              addPage={addPage}
            />
            {!empty && !revising && (
              <PromptMenu role={role} hasSelection={!!selection} busy={busy} choose={choose} field={field} />
            )}
            {options}
            <div className="ml-1.5 flex shrink-0">
              <ActionTooltip
                description={stop ? "Arrêter après cet appel" : (
                  <span className="grid gap-0.5">
                    <span>Entrée pour envoyer</span>
                    <span>Maj + Entrée pour aller à la ligne</span>
                  </span>
                )}
                disabled={disabled}
              >
                <Button
                  type={stop ? "button" : "submit"}
                  onClick={(event) => {
                    if (!stop) return;
                    // A fast stop can turn this button back into a submitter before the click ends.
                    event.preventDefault();
                    stop();
                  }}
                  size="icon-sm"
                  variant="secondary"
                  className="rounded-full enabled:active:scale-95 disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
                  aria-label={stop ? "Arrêter après cet appel" : "Envoyer"}
                  aria-busy={busy}
                  disabled={disabled}
                >
                  {stop ? (
                    <Square aria-hidden="true" className="size-3 fill-current stroke-none" />
                  ) : busy ? (
                    <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />
                  ) : (
                    <ArrowUp aria-hidden="true" strokeWidth={1.75} />
                  )}
                </Button>
              </ActionTooltip>
            </div>
          </div>
        </div>
        <details className="group mt-2 text-[11px] leading-4 text-muted-foreground">
          <summary className="flex cursor-pointer items-center gap-1.5 rounded-sm hover:text-foreground [&::-webkit-details-marker]:hidden">
            <Info aria-hidden="true" className="size-3.5 shrink-0" />
            <span>{chatProvider === "trame" ? "Assistant inclus avec Trame" : "Chat facturé via " + providerNames[chatProvider]}</span>
            <span className="shrink-0">· {maxPlanningCalls} appels max.</span>
            <ChevronDown aria-hidden="true" className="ml-auto size-3.5 shrink-0 group-open:rotate-180" />
          </summary>
          <p className="pt-1.5">
            L’agent peut effectuer jusqu’à {maxPlanningCalls} appels par tentative pour consulter les outils.
            {chatProvider === "trame" && " Chaque appel utilise la limite de l’assistant."}
            Le contexte du projet, les fiches et les pièces jointes accompagnent votre message.
            {memory && includeMemory && story.length > 0 && " La mémoire partage le même appel et peut augmenter le coût en jetons."}
            {!!selectedImages && " Jusqu’à quatre images de la sélection sont également transmises."}
          </p>
        </details>
      </form>
    </>
  );
}
