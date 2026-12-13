import { useId, useRef, useState, type ReactNode } from "react";
import { ArrowUp, ChevronDown, FileText, Info, LoaderCircle, Paperclip, X } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { IconButton } from "../studio-controls";
import { ActionTooltip } from "./action-tooltip";
import { PromptMenu, PromptStarters } from "./prompt-starters";
import { Thumbnail } from "./thumbnail";
import type { AgentProps } from "./types";

type Props = Pick<AgentProps, "editor"> & {
  empty: boolean;
  referencesOpen: boolean;
  active?: boolean;
  revising?: boolean;
  reuseAttachments?: boolean;
  busy?: boolean;
  submit: (text: string, files: File[]) => Promise<boolean>;
  options: ReactNode;
};

export function Composer({
  editor,
  empty,
  referencesOpen,
  active,
  revising,
  reuseAttachments,
  busy,
  submit,
  options,
}: Props) {
  const [text, setText] = useState("");
  const [files, setFiles] = useState<File[]>([]);
  const input = useRef<HTMLInputElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);
  const contextId = useId();
  const { selectedEntries, selectedLayers, page } = editor;
  const selection = selectedEntries.map((entry) => entry.name).join(", ");
  const selectedImages = selectedLayers.filter((layer) => layer.kind === "image").length;
  const reusing = reuseAttachments && files.length === 0;
  const attachDisabled = busy || files.length >= 4;
  const sendDisabled = busy || !text.trim();
  if (active && !revising) {
    return <div className="flex shrink-0 items-center gap-0.5 border-t bg-card px-4 py-2">{options}</div>;
  }

  function choose(prompt: string) {
    setText((current) => (current ? current + "\n" + prompt : prompt));
  }

  return (
    <>
      {empty && !referencesOpen && (
        <PromptStarters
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
          if (busy || !text.trim()) return;
          try {
            if (!(await submit(text.trim(), files))) return;
            setText("");
            setFiles([]);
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
                className="ml-auto size-6 shrink-0"
                onClick={() => editor.selectLayer(null)}
              >
                <X aria-hidden="true" />
              </IconButton>
            </>
          )}
        </div>
        <div className="rounded-md border border-input bg-background focus-within:border-ring focus-within:ring-1 focus-within:ring-ring/40">
          {files.length > 0 && (
            <ul aria-label="Pièces jointes" className="flex flex-wrap gap-2 border-b px-2.5 py-2">
              {files.map((file, index) => (
                <li key={index} className="relative">
                  <Thumbnail source={file} alt={file.name} />
                  <IconButton
                    label={"Retirer " + file.name}
                    className="absolute -end-1 -top-1 size-6 border bg-background"
                    onClick={() => setFiles(files.filter((_, position) => position !== index))}
                  >
                    <X aria-hidden="true" className="size-3.5" />
                  </IconButton>
                </li>
              ))}
            </ul>
          )}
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
            disabled={busy}
            className="block field-sizing-content max-h-28 min-h-14 resize-none rounded-none border-0 px-2.5 py-2 text-[13px] leading-5 focus-visible:ring-0"
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
                event.preventDefault();
                event.currentTarget.form?.requestSubmit();
              }
            }}
          />
          <div className="flex items-center gap-0.5 px-1.5 pb-1.5">
            <input
              type="file"
              multiple
              ref={input}
              hidden
              accept="image/png,image/jpeg,image/webp"
              onChange={(event) => {
                const next = files.concat(Array.from(event.target.files ?? []));
                event.target.value = "";
                if (next.length > 4) return void toast.error("Quatre pièces jointes maximum.");
                setFiles(next);
              }}
            />
            <ActionTooltip
              description={files.length >= 4 ? "Quatre images jointes au maximum" : "Joindre des images"}
              disabled={attachDisabled}
            >
              <IconButton
                label="Joindre des images"
                title={undefined}
                disabled={attachDisabled}
                onClick={() => input.current?.click()}
              >
                <Paperclip aria-hidden="true" />
              </IconButton>
            </ActionTooltip>
            {!empty && !revising && (
              <PromptMenu hasSelection={!!selection} busy={busy} choose={choose} field={field} />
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
            Chat facturé via OpenRouter
            <ChevronDown aria-hidden="true" className="ml-auto size-3.5 shrink-0 group-open:rotate-180" />
          </summary>
          <p className="pt-1.5">
            Le contexte du projet, les fiches et les pièces jointes accompagnent votre message.
            {!!selectedImages && " Jusqu’à quatre images de la sélection sont également transmises."}
          </p>
        </details>
      </form>
    </>
  );
}
