import { Link } from "@tanstack/react-router";
import { ArrowLeft, BookOpen, GalleryVertical, Maximize, Minimize, Moon, MoveHorizontal, RectangleVertical, Sun } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import { Button } from "@/components/ui/button";
import type { Comic } from "@/lib/comic/model";
import type { Publication, ReadingMode } from "@/lib/comic/reader";
import { cn } from "@/lib/utils";
import { useReadingReturn } from "../discover/use-discover-return";
import { EpisodeList } from "./episode-list";

type Props = {
  chapter: Publication | Comic;
  mode: ReadingMode;
  changeMode: (mode: ReadingMode) => void;
  fullscreen: boolean;
  toggleFullscreen: () => void;
  onClosePreview?: () => void;
};

function ReadingModes({ mode, changeMode, multiple }: Pick<Props, "mode" | "changeMode"> & { multiple: boolean }) {
  const modes = [
    { id: "page", icon: RectangleVertical, label: "Page entière" },
    { id: "spread", icon: BookOpen, label: "Double page" },
    { id: "scroll", icon: multiple ? GalleryVertical : MoveHorizontal, label: multiple ? "Défilement" : "Pleine largeur" },
  ] as const;
  return (
    <div role="group" aria-label="Mode de lecture" className="flex items-center rounded-[10px] bg-muted p-1">
      {modes.map(({ id, icon: Icon, label }) => (multiple || id !== "spread") && (
        <Button
          key={id} type="button" variant="ghost" aria-label={label} title={label}
          aria-pressed={mode === id} onClick={(event) => {
            if (event.detail > 0) event.currentTarget.blur();
            changeMode(id);
          }}
          className={cn(
            "h-8 gap-2 rounded-md px-2 text-[13px] font-semibold @min-[640px]/reader:h-9 @min-[640px]/reader:px-3",
            mode === id ? "bg-card shadow-sm hover:bg-card dark:hover:bg-card" : "text-muted-foreground hover:text-foreground",
          )}
        >
          <Icon className={cn("size-[18px]", mode === id && "text-primary")} aria-hidden="true" />
          <span className="hidden @min-[1024px]/reader:inline">{label}</span>
        </Button>
      ))}
    </div>
  );
}

function ReaderTitle({ title, series, creator, webtoon, season }: Publication) {
  const back = useReadingReturn(webtoon ? { format: "webtoon" } : {});
  const backLabel = back.to === "/bibliotheque" ? "Retour à ma bibliothèque" : "Retour à Découvrir";
  return (
    <div className="flex min-w-0 items-center gap-1 sm:gap-3">
      <Link {...back} aria-label={backLabel} title={backLabel} className="grid size-9 shrink-0 place-items-center rounded-md hover:bg-muted">
        <ArrowLeft aria-hidden="true" className="size-5" />
      </Link>
      <Link to="/" aria-label="Trame, accueil" className="hidden shrink-0 border-r pr-4 sm:block">
        <img src="/trame.svg" width={34} height={28} alt="" />
      </Link>
      <div className="min-w-0">
        <h1 className="comic-type truncate py-0.5 text-lg sm:text-[22px]" title={title}>{title}</h1>
        {series ? (
          <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Link to="/series/$seriesId" params={{ seriesId: series._id }} className="flex min-w-0 overflow-hidden hover:text-primary"
              title={`Voir la série « ${series.title} »`}>
              {series.title !== title && (
                <span className={cn("flex min-w-0", !webtoon && "max-[480px]:hidden")}>
                  <span className="truncate">{series.title}</span><span className="mx-1.5">·</span>
                </span>
              )}
              <span className="shrink-0">
                {season && `S${season} · `}<span className={!webtoon ? "max-[380px]:sr-only" : undefined}>Chapitre </span>
                {!webtoon && <span aria-hidden="true" className="min-[380px]:hidden">Ch. </span>}{series.chapter ?? 1}
              </span>
            </Link>
            {webtoon && (
              <>
                <span aria-hidden="true">·</span>
                <Link to="/createurs/$creatorId" params={{ creatorId: creator._id }} className="truncate hover:text-primary">
                  {creator.name}
                </Link>
              </>
            )}
          </div>
        ) : (
          <Link to="/createurs/$creatorId" params={{ creatorId: creator._id }} className="block truncate text-xs text-muted-foreground hover:text-primary">Par {creator.name}</Link>
        )}
      </div>
    </div>
  );
}

export function ReaderHeader({ chapter, mode, changeMode, fullscreen, toggleFullscreen, onClosePreview }: Props) {
  const { resolvedTheme, setTheme } = useTheme();
  const Expand = fullscreen ? Minimize : Maximize;
  const label = fullscreen ? "Quitter le plein écran" : "Plein écran";
  const { webtoon } = chapter;
  const publication = "_id" in chapter ? chapter : undefined;
  const chapters = publication?.series && (publication.previousChapter || publication.nextChapter) && (
    <EpisodeList series={publication.series} currentId={publication._id} className={cn(
      "size-9 gap-2 rounded-md px-0 text-[13px] font-semibold sm:size-10 [&>svg]:size-[18px] [&>svg]:text-primary",
      webtoon ? "sm:w-auto sm:px-4" : "xl:w-auto xl:px-4",
    )}>
      <span className={webtoon ? "hidden sm:inline" : "hidden xl:inline"}>Chapitres</span>
    </EpisodeList>
  );

  return (
    <header className="reader-bar top-0 grid grid-cols-[minmax(0,1fr)_auto_auto] items-center gap-2 border-b bg-background px-2 py-2 @min-[640px]/reader:gap-5 @min-[640px]/reader:px-5 @min-[640px]/reader:py-3 @min-[768px]/reader:grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] @min-[1024px]/reader:px-7">
      {publication ? <ReaderTitle {...publication} /> : (
        <button type="button" onClick={onClosePreview} aria-label="Retour à l’atelier"
          className="group flex min-w-0 max-w-full cursor-pointer items-center justify-self-start gap-1 rounded-md text-left @min-[640px]/reader:gap-3">
          <ArrowLeft aria-hidden="true" className="size-9 shrink-0 p-2 transition-colors group-hover:text-primary" />
          <span className="min-w-0">
            <span className="comic-type block truncate py-0.5 text-lg @min-[640px]/reader:text-[22px]">{chapter.title}</span>
            <span className="block truncate text-xs text-muted-foreground">
              Aperçu · <span className="transition-colors group-hover:text-primary">Retour à l’atelier</span>
            </span>
          </span>
        </button>
      )}
      {webtoon
        ? chapters ?? <span className="hidden text-xs font-bold tracking-widest text-primary uppercase @min-[640px]/reader:block">Webtoon</span>
        : <ReadingModes mode={mode} changeMode={changeMode} multiple={chapter.pages.length > 1} />}
      <div className="flex items-center justify-end gap-2 @min-[1280px]/reader:gap-4">
        {!webtoon && chapters}
        <Button
          type="button" variant="ghost" size="icon" className="hidden size-10 rounded-full @min-[640px]/reader:inline-flex"
          aria-label="Changer le thème" title="Changer le thème"
          onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
        >
          <Moon className="size-[19px] dark:hidden" aria-hidden="true" />
          <Sun className="hidden size-[19px] dark:block" aria-hidden="true" />
        </Button>
        <Button
          type="button" variant="brand" onClick={toggleFullscreen}
          aria-label={label} title={`${label} (F)`} aria-keyshortcuts="F"
          className="mr-1 mb-0.5 size-9 gap-2 rounded-md px-0 text-[13px] font-semibold @min-[640px]/reader:h-10 @min-[640px]/reader:w-auto @min-[640px]/reader:px-4"
        >
          <Expand className="size-[18px]" aria-hidden="true" />
          <span className="hidden @min-[640px]/reader:inline">{fullscreen ? "Quitter" : label}</span>
        </Button>
      </div>
    </header>
  );
}
