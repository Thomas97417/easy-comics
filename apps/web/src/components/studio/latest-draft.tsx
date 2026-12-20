import { ComicDialogContent } from "@/components/comics/comic-dialog";
import { SavedPages } from "@/components/comics/creations/project-preview-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogTrigger } from "@/components/ui/dialog";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { StudioSave } from "@/hooks/use-studio-save";
import type { SavedProject } from "@/lib/comic/cloud";
import { comicTime, formatComicDate } from "@/lib/comic/format";

type Props = { project: SavedProject; editor: ComicEditor; save: StudioSave };

export function LatestDraft({ project, editor, save }: Props) {
  const { savingToCloud, canReplace, isCloudCurrent } = editor;
  const date = project.updatedAt && `${formatComicDate(project.updatedAt, true)} à ${comicTime.format(project.updatedAt)}`;
  return (
    <Dialog onOpenChange={(open, event) => { if (!open && savingToCloud) event.cancel(); }}>
      <DialogTrigger
        render={<Button type="button" variant="link" size="xs" />}
        aria-label="Voir le dernier brouillon"
        className="-my-1 cursor-pointer rounded-sm px-1 text-[11px] font-semibold underline underline-offset-2 hover:text-foreground sm:text-xs"
      >
        <span>Voir<span className="hidden @min-[23rem]:inline"> le dernier brouillon</span></span>
      </DialogTrigger>
      <ComicDialogContent
        title="Dernier brouillon du compte"
        description={date ? `${project.title} · ${date}` : project.title}
        busy={savingToCloud}
        className="h-[min(90dvh,950px)] grid-rows-[auto_minmax(0,1fr)_auto_auto] overflow-hidden sm:max-w-[min(94vw,880px)]"
      >
        <SavedPages project={project} footer={comic => (
          <div className="flex flex-wrap items-center justify-end gap-3 border-t p-4">
            {!canReplace ? (
              <p role="alert" className="min-w-0 flex-1 basis-64">Terminez la proposition IA avant de charger le brouillon.</p>
            ) : !isCloudCurrent && (
              <p className="min-w-0 flex-1 basis-64 text-muted-foreground">
                Une copie de vos retouches restera sur cet appareil dans « Ouvrir un projet » → « Brouillons ».
              </p>
            )}
            <DialogClose render={<Button variant="outline" className="rounded-md" disabled={savingToCloud} />}>Annuler</DialogClose>
            <Button className="rounded-md" disabled={!canReplace || savingToCloud} onClick={() => void save.refresh(comic)}>
              {savingToCloud ? "Chargement…" : "Ouvrir dans l’atelier"}
            </Button>
          </div>
        )} />
      </ComicDialogContent>
    </Dialog>
  );
}
