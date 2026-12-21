import { Cloud, HardDrive } from "lucide-react";
import { useState } from "react";
import { ComparisonContent } from "@/components/comics/creations/comparison/comparison-content";
import { useProjectPreview } from "@/components/comics/creations/project-preview-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogClose, DialogTrigger } from "@/components/ui/dialog";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { StudioSave } from "@/hooks/use-studio-save";
import type { SavedProject } from "@/lib/comic/cloud";
import { comicTime, formatComicDate } from "@/lib/comic/format";

type Props = { project: SavedProject; editor: ComicEditor; save: StudioSave };

function DraftComparison({ project, editor, save }: Props) {
  const { savingToCloud, canReplace, isCloudCurrent, comic } = editor;
  const account = useProjectPreview(project);
  const title = comic.title === project.title ? project.title : `${comic.title} → ${project.title}`;
  const date = project.updatedAt && `${formatComicDate(project.updatedAt, true)} à ${comicTime.format(project.updatedAt)}`;
  return (
    <ComparisonContent
      title="Comparer les brouillons"
      description={date ? `${title} · Sur le compte le ${date}` : title}
      left={{ label: "Sur cet appareil", icon: HardDrive, source: comic }}
      right={{ label: "Sur le compte", icon: Cloud, ...account }}
      initialIndex={comic.pages.indexOf(editor.page)}
      count={Math.max(comic.pages.length, account.source?.pages.length ?? project.pageCount)}
      webtoon={comic.webtoon}
      busy={savingToCloud}
    >
      <div className="flex flex-wrap items-center justify-end gap-2 border-t p-3 sm:gap-3 sm:p-4">
        {!canReplace ? (
          <p role="alert" className="min-w-0 flex-1 basis-full sm:basis-64">Terminez la proposition IA avant de charger le brouillon.</p>
        ) : !isCloudCurrent && (
          <p className="min-w-0 flex-1 basis-full text-muted-foreground sm:basis-64">
            Une copie de vos retouches restera sur cet appareil dans « Ouvrir un projet » → « Brouillons ».
          </p>
        )}
        <DialogClose render={<Button variant="outline" className="rounded-md" disabled={savingToCloud} />}>Annuler</DialogClose>
        {account.source && !account.error && (
          <Button className="rounded-md" disabled={!canReplace || savingToCloud} onClick={() => void save.refresh(account.source)}>
            {savingToCloud ? "Chargement…" : "Ouvrir la version du compte"}
          </Button>
        )}
      </div>
    </ComparisonContent>
  );
}

export function LatestDraft(props: Props) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={visible => { if (!props.editor.savingToCloud) setOpen(visible); }}>
      <DialogTrigger
        render={<Button type="button" variant="link" size="xs" />}
        aria-label="Voir le dernier brouillon"
        className="-my-1 cursor-pointer rounded-sm px-1 text-[11px] font-semibold underline underline-offset-2 hover:text-foreground sm:text-xs"
      >
        <span>Voir<span className="hidden @min-[23rem]:inline"> le dernier brouillon</span></span>
      </DialogTrigger>
      {open && <DraftComparison {...props} />}
    </Dialog>
  );
}
