import { Link } from "@tanstack/react-router";
import { BookOpen, ChevronRight, List } from "lucide-react";
import { useRef, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogTrigger } from "@/components/ui/dialog";
import { useRouteList } from "@/hooks/use-route-list";
import type { Publication } from "@/lib/comic/reader";
import { seriesChapters } from "@/lib/comic/route-lists";
import { cn } from "@/lib/utils";
import { ComicDialogContent } from "../comic-dialog";
import { ComicLoading, ComicLoadMore } from "../comic-layout";

type Props = {
  series: NonNullable<Publication["series"]>;
  currentId: Publication["_id"];
};

function showCurrentChapter(item: HTMLSpanElement | null) {
  item?.scrollIntoView?.({ block: "center" });
}

function Chapters({ series, currentId }: Props) {
  const { results, status, loadMore } = useRouteList(seriesChapters, { seriesId: series._id });
  if (status === "LoadingFirstPage") return <ComicLoading label="Chargement des chapitres…" />;

  return (
    <div className="min-h-0 overflow-y-auto overscroll-contain p-2">
      <ol>
        {results.map(({ _id, series, season, title, cover }) => {
          const current = _id === currentId;
          const content = (
            <>
              {cover && <img src={cover} alt="" loading="lazy" className="h-12 w-16 shrink-0 rounded object-cover object-top" />}
              <span className="min-w-0 flex-1">
                <span className={cn("block text-xs font-medium", current ? "text-primary" : "text-muted-foreground")}>
                  {season && `S${season} · `}Chapitre {series?.chapter ?? 1}
                </span>
                <span className="block text-sm font-bold wrap-anywhere">{title}</span>
              </span>
            </>
          );
          return (
            <li key={_id}>
              {current ? (
                <span ref={showCurrentChapter} aria-current="page" className="flex items-center gap-3 rounded-md bg-accent p-3">
                  {content}
                  <span className="flex items-center gap-1 font-semibold text-primary">
                    <BookOpen aria-hidden="true" className="size-4" /> Actuel
                  </span>
                </span>
              ) : (
                <Link to="/publications/$publicationId" params={{ publicationId: _id }}
                  className="flex items-center gap-3 rounded-md p-3 hover:bg-muted focus-visible:-outline-offset-2">
                  {content}<ChevronRight aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />
                </Link>
              )}
            </li>
          );
        })}
      </ol>
      <ComicLoadMore status={status} onMore={loadMore} />
    </div>
  );
}

export function EpisodeList({ series, currentId, primary, className, children }: Props & {
  primary?: boolean;
  className: string;
  children?: ReactNode;
}) {
  // En plein écran natif, le navigateur ne montre que les descendants du lecteur.
  const host = useRef<HTMLElement>(null);
  return (
    <Dialog onOpenChange={(open) => {
      if (open) host.current = document.fullscreenElement instanceof HTMLElement ? document.fullscreenElement : null;
    }}>
      <DialogTrigger aria-label="Tous les chapitres" title="Tous les chapitres"
        render={<Button variant={primary ? "default" : "outline"} className={className} />}>
        <List aria-hidden="true" />
        {children ?? (primary ? "Tous les chapitres" : "Chapitres")}
      </DialogTrigger>
      <ComicDialogContent
        title="Tous les chapitres" description={`Chapitre ${series.chapter ?? 1} · ${series.title}`}
        // Après un clic, le focus sur le bouton empêcherait l’en-tête de se masquer.
        finalFocus={(interaction) => interaction === "keyboard"}
        portalContainer={host} className="max-h-[85dvh] grid-rows-[auto_minmax(0,1fr)] overflow-hidden"
      >
        <Chapters series={series} currentId={currentId} />
      </ComicDialogContent>
    </Dialog>
  );
}
