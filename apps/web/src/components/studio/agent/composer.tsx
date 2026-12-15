import { useId, useRef, useState, type ReactNode } from "react";
import { ArrowUp, ChevronDown, FileText, Info, LoaderCircle, X } from "lucide-react";
import { maxAgentAttachments } from "@my-better-t-app/backend/agent/commands";
import { maxPlanningCalls, providerNames, type AgentProvider, type AgentRole } from "@my-better-t-app/backend/agent/models";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { toast } from "@/components/ui/toast";
import type { ComicPage } from "@/lib/comic/model";
import type { Memory, Story } from "@/lib/comic/agent/narrative";
import { IconButton } from "../studio-controls";
import { ActionTooltip } from "./action-tooltip";
import { AttachmentList, AttachmentMenu } from "./attachments";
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
  revising?: boolean;
  reuseAttachments?: boolean;
  busy?: boolean;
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
  revising,
  reuseAttachments,
  busy,
  submit,
  options,
}: Props) {
  const [text, setText] = useState("");
  const [includeMemory, setIncludeMemory] = useState(true);
  const [attachments, setAttachments] = useState<ComposerAttachment[]>([]);
  const field = useRef<HTMLTextAreaElement>(null);
  const contextId = useId();
  const { selectedEntries, selectedLayers, page } = editor;
  const selection = selectedEntries.map((entry) => entry.name).join(", ");
  const selectedImages = selectedLayers.filter((layer) => layer.kind === "image").length;
  const reusing = reuseAttachments && attachments.length === 0;
  const sendDisabled = needsConnection || busy || (active && !revising) || !text.trim();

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
        className="studio-scroll-area z-10 max-h-[60%] shrink-0 overflow-y-auto overscroll-contain border-t bg-card px-4 py-3"
        onSubmit={async (event) => {
          event.preventDefault();
          if (sendDisabled) return;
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
        <div id={contextId} className="mb-2 flex min-h-5 items-center gap-1.5 text-xs text-muted-foreground">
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
        <div className="rounded-md border border-input bg-background focus-within:border-ring focus-within:ring-1 focus-within:ring-ring/40">
          <AttachmentList attachments={attachments} busy={busy} remove={removeAttachment} />
          {reusing && (
            <p className="px-2.5 pt-2 text-[11px] leading-4 text-muted-foreground">
              Les pièces jointes du découpage précédent seront réutilisées.
            </p>
          )}
          <Textarea
            aria-label="Message à l’agent"
            aria-describedby={contextId}
            ref={field}
            rows={2}
            placeholder={revising ? "Proposez une modification au découpage…" : "Décrivez votre demande…"}
            value={text}
            onChange={(event) => setText(event.target.value)}
            maxLength={6000}
            className="block field-sizing-content max-h-28 min-h-14 resize-none rounded-none border-0 px-2.5 py-2 text-[13px] leading-5 focus-visible:ring-0"
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                if (!sendDisabled) event.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <div className="flex items-center gap-0.5 px-1.5 pb-1.5">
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
            <div className="ml-auto flex shrink-0">
              <ActionTooltip description="Envoyer la demande" disabled={sendDisabled}>
                <Button
                  type="submit"
                  size="sm"
                  variant="secondary"
                  className="rounded-md font-semibold disabled:bg-muted disabled:text-muted-foreground disabled:opacity-100"
                  aria-label="Envoyer"
                  aria-busy={busy}
                  disabled={sendDisabled}
                >
                  {busy ? (
                    <LoaderCircle aria-hidden="true" className="motion-safe:animate-spin" />
                  ) : (
                    <ArrowUp aria-hidden="true" />
                  )}
                  <span className="hidden min-[340px]:inline">Envoyer</span>
                </Button>
              </ActionTooltip>
            </div>
          </div>
        </div>
        <details className="group mt-2 text-[11px] leading-4 text-muted-foreground">
          <summary className="flex cursor-pointer items-center gap-1.5 rounded-sm hover:text-foreground [&::-webkit-details-marker]:hidden">
            <Info aria-hidden="true" className="size-3.5 shrink-0" />
            <span>Chat facturé via {providerNames[chatProvider]}</span>
            <span className="shrink-0">· {maxPlanningCalls} appels max.</span>
            <ChevronDown aria-hidden="true" className="ml-auto size-3.5 shrink-0 group-open:rotate-180" />
          </summary>
          <p className="pt-1.5">
            L’agent peut effectuer jusqu’à {maxPlanningCalls} appels de chat facturés par tentative pour consulter les outils.
            Le contexte du projet, les fiches et les pièces jointes accompagnent votre message.
            {memory && includeMemory && story.length > 0 && " La mémoire partage le même appel et peut augmenter le coût en jetons."}
            {!!selectedImages && " Jusqu’à quatre images de la sélection sont également transmises."}
          </p>
        </details>
      </form>
    </>
  );
}
