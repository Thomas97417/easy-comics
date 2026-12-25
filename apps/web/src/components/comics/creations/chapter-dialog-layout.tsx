import { Files, LoaderCircle, Send } from "lucide-react";
import type { ReactNode, RefObject } from "react";
import { CompactCount } from "@/components/compact-count";
import { Button } from "@/components/ui/button";
import { DialogClose, DialogFooter } from "@/components/ui/dialog";
import type { SavedProject } from "@/lib/comic/cloud";
import { comicSequences, comicPages } from "@/lib/comic/format";
import { attachSiteScrollbars } from "@/lib/site-scrollbars";
import { cn } from "@/lib/utils";
import { creationButton, publishButton } from "./creation-ui";
import { ProjectCover } from "./project-cover";

export const chapterDialogClass = "grid-rows-[auto_minmax(0,1fr)] overflow-hidden sm:max-w-[min(46rem,calc(100%-2rem))]";
export const chapterDialogSubmit = cn(publishButton, "mr-[3px] mb-[3px]");

export function ChapterPublishButton({ project, progress, disabled, label, onClick }: {
  project: SavedProject;
  progress?: number;
  disabled: boolean;
  label: string;
  onClick?: () => void;
}) {
  const busy = progress !== undefined;
  return (
    <>
      <Button type={onClick ? "button" : "submit"} className={chapterDialogSubmit}
        disabled={disabled || busy} aria-busy={busy} onClick={onClick}>
        {busy ? <LoaderCircle aria-hidden="true" className="size-4 motion-safe:animate-spin" /> : <Send aria-hidden="true" className="size-4" />}
        {label}
      </Button>
      <span role="status" className="sr-only">
        {busy && (progress < project.pageCount
          ? `Préparation des ${project.webtoon ? "séquences" : "planches"} (${progress}/${project.pageCount})…`
          : "Envoi de la publication…")}
      </span>
    </>
  );
}

export function ChapterDialogLayout({ project, busy, children }: { project: SavedProject; busy: boolean; children: ReactNode }) {
  return (
    <div ref={attachSiteScrollbars} className="grid min-h-0 min-w-0 overflow-y-auto overscroll-contain sm:grid-cols-[36%_minmax(0,1fr)]">
      <div className="flex items-center border-b bg-muted/50 sm:flex-col sm:justify-center sm:border-r sm:border-b-0">
        <ProjectCover project={project} disabled={busy} className="h-26 w-24 shrink-0 p-2.5 sm:h-72 sm:w-full sm:flex-1 sm:p-6 sm:[&>img]:max-h-62" />
        <div className="min-w-0 p-4 sm:w-full sm:border-t sm:py-5 sm:text-center">
          <p className="mb-1 text-xs font-medium text-muted-foreground">Brouillon enregistré</p>
          <h3 title={project.title} className="line-clamp-3 text-base leading-tight font-extrabold tracking-tight wrap-anywhere sm:text-xl">{project.title}</h3>
          <p className="mt-1.5 inline-flex items-center gap-1.5 text-[13px] font-medium text-muted-foreground">
            <Files aria-hidden="true" className="size-4" /> <CompactCount count={project.pageCount} format={project.webtoon ? comicSequences : comicPages} />
          </p>
        </div>
      </div>
      <div className="flex min-w-0 flex-col gap-4 p-4 sm:gap-5 sm:p-6">{children}</div>
    </div>
  );
}

export function ChapterDialogActions({ busy, cancelRef, children }: {
  busy: boolean;
  cancelRef?: RefObject<HTMLButtonElement | null>;
  children: ReactNode;
}) {
  return (
    <DialogFooter className="mt-auto gap-3 min-[440px]:flex-row min-[440px]:items-start min-[440px]:justify-end">
      <DialogClose
        ref={cancelRef} disabled={busy}
        render={<Button type="button" variant="outline" className={cn(creationButton, "h-[calc(2.5rem_+_3px)]")} />}
      >
        Annuler
      </DialogClose>
      {children}
    </DialogFooter>
  );
}
