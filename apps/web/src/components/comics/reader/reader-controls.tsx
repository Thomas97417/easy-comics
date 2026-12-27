import { ChevronDown, ChevronLeft, ChevronRight, Keyboard } from "lucide-react";
import { DirectionProvider } from "@base-ui/react/direction-provider";
import { Button } from "@/components/ui/button";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import type { readingPosition } from "@/lib/comic/reader";
import { cn } from "@/lib/utils";
import { ZoomControls } from "../zoom-controls";
import { ComicDialogContent } from "../comic-dialog";
import { ReaderCommentsLink } from "./reader-comments-link";
import type { ReaderDetails } from "./use-reader-position";

const shortcuts = [
  ["Reculer ou avancer", "←", "→"],
  ["Première ou dernière page", "Début", "Fin"],
  ["Agrandir ou réduire", "+", "−"],
  ["Réinitialiser le zoom", "0"],
  ["Plein écran", "F"],
  ["Quitter le plein écran", "Échap"],
];

function Shortcuts() {
  return (
    <Dialog>
      <DialogTrigger
        aria-label="Raccourcis clavier"
        render={<Button type="button" variant="ghost" className="h-10 rounded-md text-[13px]" />}
      >
        <Keyboard aria-hidden="true" className="size-[19px]" />
        <span className="hidden @min-[1024px]/reader:inline">Raccourcis</span>
      </DialogTrigger>
      <ComicDialogContent title="Raccourcis clavier">
        <dl className="space-y-4 p-5 text-sm sm:p-6">
          {shortcuts.map(([action, ...keys]) => (
            <div key={action} className="flex items-center justify-between gap-2">
              <dt>{action}</dt>
              <dd className="flex gap-1">
                {keys.map((key) => <kbd key={key} className="min-w-7 rounded-md border border-b-2 bg-muted px-1.5 py-0.5 text-center text-xs">{key}</kbd>)}
              </dd>
            </div>
          ))}
        </dl>
      </ComicDialogContent>
    </Dialog>
  );
}

type TurnProps = {
  direction: -1 | 1;
  turn: (direction: -1 | 1) => void;
  target: number | { title: string } | null;
  side?: boolean;
  rtl?: boolean;
};

export function TurnButton({ direction, target, turn, side, rtl = false }: TurnProps) {
  const back = direction === -1;
  const left = back !== rtl;
  const Icon = left ? ChevronLeft : ChevronRight;
  const chapter = typeof target === "number" ? null : target;
  const label = chapter
    ? back ? "Chapitre précédent" : "Chapitre suivant"
    : back ? "Page précédente" : "Page suivante";
  const disabled = target === null;
  if (side && disabled) return null;
  return (
    <Button
      type="button" variant={side ? "outline" : "ghost"} size="icon"
      disabled={disabled} onClick={() => turn(direction)}
      aria-label={label} aria-keyshortcuts={left ? "ArrowLeft" : "ArrowRight"}
      title={chapter ? `${label} · ${chapter.title}` : label}
      className={cn(
        "rounded-full",
        side ? "reader-bar absolute top-1/2 hidden size-12 -translate-y-1/2 shadow-sm enabled:hover:border-primary enabled:hover:text-primary @min-[768px]/reader:flex" : "size-9 @min-[400px]/reader:size-10 @min-[768px]/reader:hidden",
        side && (left ? "left-[calc(var(--gutter)/2-1.5rem)]" : "right-[calc(var(--gutter)/2-1.5rem)]"),
      )}
    >
      <Icon aria-hidden="true" className={side ? "size-6" : "size-5"} />
      {chapter && side && <span className="absolute top-full mt-2.5 text-xs font-medium text-muted-foreground">{label}</span>}
    </Button>
  );
}

type Props = {
  rtl: boolean;
  count: number;
  comments?: number;
  details: ReaderDetails;
  position: ReturnType<typeof readingPosition>;
  goTo: (index: number) => void;
  previous: TurnProps["target"];
  next: TurnProps["target"];
  turn: TurnProps["turn"];
  zoom: number;
  changeZoom: (percent: number) => void;
  fullscreen: boolean;
};

export function ReaderControls({ rtl, count, comments, details, position, goTo, previous, next, turn, zoom, changeZoom, fullscreen }: Props) {
  const solo = position.offset === 1;
  // Avec une couverture, les positions 1, 2, 3 du curseur affichent les pages 1, 2–3, 4–5.
  const sliderValue = (index: number) => solo ? Math.ceil(index / 2) + 1 : index + 1;
  const last = position.last === count - 1;
  const showEnd = last && !details?.inDetails;
  const detailsLabel = details?.inDetails ? "Retour aux planches" : showEnd ? "Fin du chapitre" : "Détails du chapitre";
  return (
    <div data-return={details?.fromShortcut || undefined}
      className="reader-bar reader-controls relative bottom-0 flex items-center justify-between gap-1 border-t bg-background px-2 py-2 @min-[640px]/reader:px-5 @min-[640px]/reader:py-2.5 @min-[768px]/reader:grid @min-[768px]/reader:grid-cols-[1fr_auto_1fr] @min-[768px]/reader:gap-4 @min-[1024px]/reader:px-7">
      {position.lastStart > 0 && (
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-0.5 bg-border @min-[640px]/reader:hidden">
          <div className={cn("h-full bg-brand", rtl && "ml-auto")} style={{ width: `${100 * (position.last + 1) / count}%` }} />
        </div>
      )}
      <div className="hidden items-center gap-1 text-muted-foreground @min-[768px]/reader:flex">
        {!fullscreen && (
          <>
            <Shortcuts />
            {comments !== undefined && <>
              <span className="mx-1.5 h-5 border-l" />
              <ReaderCommentsLink count={comments} details={details} />
            </>}
          </>
        )}
      </div>
      <nav aria-label="Pages de la publication" className={cn("flex min-w-0 items-center justify-center gap-1 @min-[640px]/reader:gap-3", rtl && "flex-row-reverse")}>
        <TurnButton rtl={rtl} direction={-1} target={previous} turn={turn} />
        {position.lastStart > 0 && (
          <DirectionProvider direction={rtl ? "rtl" : "ltr"}>
            <Slider dir={rtl ? "rtl" : "ltr"}
              label="Aller à la page" min={1} max={sliderValue(position.lastStart)} step={solo ? 1 : position.step}
              value={sliderValue(position.first)} thumbAlignment="center"
              onValueChange={(value) => goTo(solo ? Math.max(0, 2 * Number(value) - 3) : Number(value) - 1)}
              className="hidden cursor-pointer px-2 @min-[640px]/reader:block @min-[640px]/reader:data-[orientation=horizontal]:w-[20cqw] [&>div]:h-8 [&_[data-slot=slider-track]]:bg-border [&_[data-slot=slider-range]]:bg-brand [&_[data-slot=slider-thumb]]:border-brand"
            />
          </DirectionProvider>
        )}
        <span role="status" aria-atomic="true" className="text-center text-xs font-semibold whitespace-nowrap tabular-nums @min-[400px]/reader:text-[13px]">
          <span className="@max-[400px]/reader:sr-only">{position.first === position.last ? "Page" : "Pages"} </span>
          {position.label} <span className="font-medium text-muted-foreground">/ {count}</span>
        </span>
        <TurnButton rtl={rtl} direction={1} target={next} turn={turn} />
      </nav>
      <div className="flex items-center justify-end">
        <ZoomControls zoom={zoom} changeZoom={changeZoom} />
        {comments !== undefined && (!fullscreen || last) && (
          <a href={details?.inDetails ? "#haut-de-page" : showEnd ? "#fin-du-chapitre" : "#publication"}
            onClick={details?.inDetails ? details.returnToReading : details?.rememberPosition}
            aria-label={detailsLabel} title={detailsLabel}
            className={cn(
              "ml-1 hidden h-9 min-w-9 items-center justify-center gap-1 rounded-md hover:bg-muted min-[360px]:inline-flex sm:ml-4",
              showEnd && "bg-accent text-accent-foreground hover:bg-accent/70 lg:px-3",
            )}>
            {showEnd && <span className="hidden text-[13px] font-semibold lg:inline">{detailsLabel}</span>}
            <ChevronDown className={cn("size-5", details?.inDetails && "rotate-180")} aria-hidden="true" />
          </a>
        )}
      </div>
    </div>
  );
}
