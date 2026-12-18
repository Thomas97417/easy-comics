import { ArrowUp, ChevronUp, MessageSquareText, MousePointer2 } from "lucide-react";
import { annotationSources } from "@my-better-t-app/backend/agent/annotations";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { MessageAnnotations } from "./message-annotations";
import { AnnotatePage, type Selection } from "./storyboard-selection";
import type { StoryboardDraft } from "./use-storyboard-draft";

type Props = {
  draft: StoryboardDraft;
  selection?: Selection;
  close: () => void;
};

export function StoryboardAnnotations({ draft, selection, close }: Props) {
  const { batch, busy } = draft;
  const notes = batch?.notes ?? draft.notes;
  const sources = annotationSources(notes).size;
  const count = notes.length + (notes.length === 1 ? " annotation" : " annotations");

  async function send() {
    if (!batch || busy || batch.issue || !notes.length) return;
    if (await batch.send()) close();
  }

  return (
    <footer className="shrink-0 space-y-2 border-t bg-muted/40 p-3 sm:px-6 sm:py-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {notes.length ? (
          <Popover modal>
            <PopoverTrigger aria-label={count} render={<Button type="button" variant="ghost" className="-ml-2 rounded-md" />}>
              <MessageSquareText aria-hidden="true" className="text-blue-600 dark:text-blue-400" />
              <span role="status">{count}</span>
              <ChevronUp aria-hidden="true" className="size-3.5 text-muted-foreground" />
            </PopoverTrigger>
            <PopoverContent side="top" align="start" sideOffset={10}
              className="max-h-[min(60dvh,var(--available-height))] w-96 max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain rounded-xl border p-3 shadow-xl ring-0">
              <div className="flex items-center justify-between gap-2">
                <PopoverTitle>Annotations<span className="hidden sm:inline"> à envoyer</span></PopoverTitle>
                <Button type="button" variant="link" size="sm" onClick={close}>Voir dans le chat</Button>
              </div>
              <MessageAnnotations notes={notes} draft={draft} inStoryboard />
            </PopoverContent>
          </Popover>
        ) : (
          <p role="status" className="flex min-w-32 flex-1 items-center gap-2 text-xs font-medium">
            <MousePointer2 className="size-4 shrink-0 text-blue-600 dark:text-blue-400" aria-hidden="true" />
            Sélectionnez une zone à annoter
          </p>
        )}
        {selection && <AnnotatePage selection={selection} />}
        {notes.length > 0 && (
          <Button type="button" variant="brand" className="ml-auto grow rounded-lg min-[460px]:grow-0"
            disabled={busy || !batch || !!batch.issue} onClick={send}>
            <ArrowUp aria-hidden="true" /> {busy ? "Envoi…" : "Envoyer à l’IA"}
          </Button>
        )}
      </div>
      {sources > 1 && <p className="text-xs text-muted-foreground">L’envoi regroupe les annotations de {sources} découpages.</p>}
      {sources === 1 && !draft.notes.length && (
        <p className="text-xs text-muted-foreground">Le brouillon concerne un autre découpage de cette conversation.</p>
      )}
      {draft.revisingPreview && <p className="text-xs text-muted-foreground">L’envoi remplacera l’aperçu en cours. Les illustrations resteront dans le chat.</p>}
      {batch?.issue && !!notes.length && <p role="alert" className="text-xs text-destructive">{batch.issue}</p>}
    </footer>
  );
}
