import { ChevronUp, Eye, EyeOff, MessageSquareText, MousePointer2, Trash2, X } from "lucide-react";
import { annotationSources } from "@my-better-t-app/backend/agent/annotations";
import { Button } from "@/components/ui/button";
import { Popover, PopoverClose, PopoverContent, PopoverTitle, PopoverTrigger } from "@/components/ui/popover";
import { IconButton } from "../../studio-controls";
import { MessageAnnotations } from "../message-annotations";
import { ImageGallery } from "../image-gallery";
import { AnnotatePage, type Selection } from "../storyboard-selection";
import type { StoryboardDraft } from "../use-storyboard-draft";

type Props = {
  draft: StoryboardDraft;
  selection?: Selection;
  close: () => void;
};

function AnnotationList({ draft, close }: Pick<Props, "draft" | "close">) {
  const notes = draft.batch?.notes ?? draft.notes;
  const count = notes.length + (notes.length === 1 ? " annotation" : " annotations");
  if (!notes.length) return (
    <p role="status" className="flex items-center gap-1.5 px-2 font-medium whitespace-nowrap">
      <MousePointer2 className="size-4 text-primary" aria-hidden="true" />
      <span className="hidden min-[400px]:inline">Choisir une zone</span>
      <span className="min-[400px]:hidden">Annoter</span>
    </p>
  );
  return (
    <Popover modal>
      <PopoverTrigger aria-label={count} title="Relire les annotations"
        render={<Button type="button" variant="ghost" className="rounded-lg px-2" />}>
        <MessageSquareText aria-hidden="true" className="text-primary" />
        <span role="status" className="max-[399px]:sr-only">{count}</span>
        <span aria-hidden="true" className="min-[400px]:hidden">{notes.length}</span>
        <ChevronUp aria-hidden="true" className="size-3.5 text-muted-foreground" />
      </PopoverTrigger>
      <PopoverContent side="top" align="center" sideOffset={12}
        className="max-h-[min(60dvh,var(--available-height))] w-96 max-w-[calc(100vw-2rem)] overflow-y-auto overscroll-contain rounded-xl border p-3 shadow-xl ring-0">
        <div className="flex items-center justify-between gap-2">
          <PopoverTitle>Annotations<span className="hidden sm:inline"> à envoyer</span></PopoverTitle>
          <Button type="button" variant="link" size="sm" onClick={close}>Voir dans le chat</Button>
        </div>
        <MessageAnnotations notes={notes} draft={draft} inStoryboard />
      </PopoverContent>
    </Popover>
  );
}

function ClearAnnotations({ draft }: Pick<Props, "draft">) {
  const source = draft.sourceTurnId;
  const scope = source ? "de ce découpage" : "de l’atelier";
  return (
    <Popover modal>
      <PopoverTrigger disabled={!draft.notes.length || draft.busy}
        render={<IconButton label={"Effacer les annotations " + scope} className="hover:text-destructive" />}>
        <Trash2 aria-hidden="true" />
      </PopoverTrigger>
      <PopoverContent side="top" sideOffset={12} className="max-w-[calc(100vw-2rem)] rounded-xl border p-3 shadow-xl ring-0">
        <PopoverTitle>Effacer {draft.notes.length === 1 ? "l’annotation" : `les ${draft.notes.length} annotations`} {scope} ?</PopoverTitle>
        <div className="flex justify-end gap-2">
          <PopoverClose render={<Button type="button" variant="ghost" className="rounded-md" />}>Annuler</PopoverClose>
          <PopoverClose render={<Button type="button" variant="destructive" className="rounded-md" />}
            onClick={() => draft.clearAnnotations(source)}>Effacer</PopoverClose>
        </div>
      </PopoverContent>
    </Popover>
  );
}

export function AnnotationTools({ draft, selection, close }: Props) {
  const { batch, busy } = draft;
  const notes = batch?.notes ?? draft.notes;
  const sources = annotationSources(notes).size;
  const notice = [
    sources > 1 && `L’envoi regroupe les annotations de ${sources} découpages.`,
    sources === 1 && draft.sourceTurnId && !draft.notes.length && "Le brouillon concerne un autre découpage de cette conversation.",
    sources > 0 && notes.some((note) => note.studio) && "L’envoi inclut les annotations de l’atelier et du découpage.",
    sources === 1 && !draft.sourceTurnId && !draft.notes.length && "Le brouillon concerne un découpage de cette conversation.",
    batch?.notice,
    batch?.gallery?.notice,
    draft.revisingPreview && "L’envoi remplacera l’aperçu en cours. Les illustrations resteront dans le chat.",
  ].filter(Boolean).join(" ");
  const disabled = busy || !batch || !!batch.issue || !notes.length;

  async function send() {
    if (!disabled && await batch.send()) close();
  }

  return (
    <div className="storyboard-tools fixed inset-x-0 z-40 mx-auto flex w-fit max-w-[calc(100vw-1rem)] flex-col items-center gap-1.5">
      {batch?.gallery && (
        <ImageGallery images={batch.gallery.items} kind="attachments" remove={batch.gallery.remove} busy={busy}
          className="max-w-full flex-nowrap overflow-x-auto rounded-xl border bg-popover p-1 shadow-xl [&>li]:shrink-0" />
      )}
      {!!notes.length && (batch?.issue || notice) && (
        <p role={batch?.issue ? "alert" : "status"}
          className="max-w-lg rounded-lg border bg-popover px-3 py-1.5 text-center text-xs shadow-lg [&[role=alert]]:text-destructive">
          {batch?.issue || notice}
        </p>
      )}
      <div role="group" aria-label="Outils d’annotation"
        className="flex items-center gap-0.5 rounded-xl border border-foreground/10 bg-popover p-1 text-xs shadow-xl ring-1 ring-black/5 sm:gap-1 dark:bg-muted">
        <AnnotationList draft={draft} close={close} />
        {selection && (
          <>
            <span aria-hidden="true" className="mx-0.5 h-4 w-px bg-foreground/15" />
            <AnnotatePage selection={selection} />
            <IconButton label={selection.hideMarkers ? "Afficher les repères" : "Masquer les repères"}
              aria-pressed={selection.hideMarkers} onClick={selection.toggleMarkers}>
              {selection.hideMarkers ? <Eye aria-hidden="true" /> : <EyeOff aria-hidden="true" />}
            </IconButton>
            <ClearAnnotations draft={draft} />
          </>
        )}
        <Button type="button" aria-label="Envoyer à l’IA" disabled={disabled} onClick={send}
          className="mx-0.5 h-8 rounded-lg bg-brand px-3 font-semibold text-brand-foreground hover:bg-brand/90 disabled:bg-foreground/10 disabled:text-muted-foreground disabled:opacity-100">
          {busy ? "Envoi…" : "Envoyer"}
        </Button>
        {selection && (
          <IconButton label="Terminer" title="Quitter le mode annotation (Échap)" onClick={selection.finish}>
            <X aria-hidden="true" />
          </IconButton>
        )}
      </div>
    </div>
  );
}
