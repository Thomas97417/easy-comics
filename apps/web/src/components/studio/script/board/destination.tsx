import { useContext } from "react";
import { ArrowUpRight, ChevronDown, FilePlus2, MessagesSquare } from "lucide-react";
import { maxComicPages } from "@my-better-t-app/backend/comic-file";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { beatTitle, type Beat } from "@/lib/comic/story/plan";
import { TextField } from "../../inspector-fields";
import { IconButton, StudioMenu } from "../../studio-controls";
import { ChapterJump } from "../use-chapter-navigation";
import { Choice } from "./choices";
import { Progress } from "./progress";
import type { Board } from "./use-board";

type Props = { board: Board; beat: Beat };

function ChapterDestination({ board, beat }: Props) {
  const jump = useContext(ChapterJump);
  const { author } = board;
  const { chapter: current, series } = author.series;
  const list = author.chapterLists?.chapters;
  const target = jump ? beat.chapter ?? current : undefined;
  const future = !!(series && target && target > series.chapterCount + 1);
  const progress = board.progress(beat);
  const linked = progress && progress !== "À développer";
  const other = target && target !== current;
  const existing = other && author.chapter.beats.find(item => item.seriesBeatId === beat.id);
  const assign = (chapter?: number) => board.patch(beat.id, { chapter });
  const label = target ? `le chapitre ${target}` : beat.chapter ? "le projet ouvert" : "ce chapitre";
  return (
    <div className="space-y-2">
      <div className="flex items-center gap-1">
        <span className="mr-auto shrink-0 font-semibold">Chapitre prévu</span>
        <TextField label="Chapitre prévu" value={beat.chapter?.toString() ?? ""} placeholder="N°" maxLength={4}
          className="w-13 px-1 text-center" onCommit={value => {
            const chapter = value.trim() ? Number(value) : undefined;
            if (chapter === undefined || Number.isInteger(chapter) && chapter > 0 && chapter <= 9999) assign(chapter);
          }} />
        {jump && series && <DropdownMenu>
          <DropdownMenuTrigger aria-label="Choisir un autre chapitre" title="Choisir un autre chapitre"
            render={<Button variant="ghost" size="sm" className="cursor-pointer rounded-md px-1.5" />}>
            Changer <ChevronDown className="size-3.5" />
          </DropdownMenuTrigger>
          <StudioMenu align="end" className="max-w-72">
            <DropdownMenuItem onClick={() => assign()}>Sans chapitre prévu</DropdownMenuItem>
            {list?.results.map(item => (
              <DropdownMenuItem key={item.projectId} onClick={() => assign(item.chapter)}>
                <span className="shrink-0">Ch. {item.chapter}</span>
                <span className="truncate">{item.title}</span>
              </DropdownMenuItem>
            ))}
            {list?.status !== "Exhausted" && <DropdownMenuItem disabled={list?.status !== "CanLoadMore"}
              closeOnClick={false} onClick={list?.loadMore}>Afficher plus de chapitres</DropdownMenuItem>}
            <DropdownMenuItem disabled={series.chapterCount >= 9999} onClick={() => assign(series.chapterCount + 1)}>
              Ch. {series.chapterCount + 1} · Prochain chapitre
            </DropdownMenuItem>
          </StudioMenu>
        </DropdownMenu>}
        {jump && beat.chapter && !future && <IconButton label={`Ouvrir le chapitre ${beat.chapter}`} onClick={() => jump(beat.chapter!)}>
          <ArrowUpRight />
        </IconButton>}
      </div>
      {future ? <p className="text-muted-foreground">Ce chapitre n’existe pas encore. Choisis un chapitre disponible ou le prochain numéro.</p> : <>
        {!jump && beat.chapter && <p className="text-muted-foreground wrap-anywhere">
          Sans série liée, le numéro est indicatif. La scène reste dans « {board.editor.comic.title} ».
        </p>}
        <Button variant="outline" className="w-full cursor-pointer rounded-md border-primary/30 bg-accent/40"
          onClick={() => other && jump ? jump(target, beat.id) : author.develop(beat)}>
          {linked ? `Voir la scène du chapitre${target ? " " + target : ""}` : "Développer dans " + label}
          <ArrowUpRight className="text-primary" />
        </Button>
      </>}
      {existing && <button type="button" className="font-medium text-primary hover:underline"
        onClick={() => author.show("chapter", existing.id)}>Voir aussi la scène du chapitre {current}</button>}
    </div>
  );
}

export function Destination({ board, beat }: Props) {
  const { editor, author } = board;
  const { pages, webtoon } = editor.comic;
  const page = pages.find(p => p.id === beat.pageId);
  const unit = webtoon ? "Séquence" : "Page";
  const origin = author.series.plan.beats.find(b => b.id === beat.seriesBeatId);
  return (
    <section className="space-y-2 border-t pt-3">
      <Progress status={board.progress(beat)} />
      {board.series ? <ChapterDestination board={board} beat={beat} /> : <>
        {origin && (
          <button type="button" className="flex w-full cursor-pointer items-center gap-1 text-primary"
            onClick={() => author.show("series", origin.id)}>
            <ArrowUpRight className="size-3.5 shrink-0" /><span className="truncate">Série · {beatTitle(origin)}</span>
          </button>
        )}
        <div className="flex items-center gap-2">
          <span className="font-semibold">{unit}</span>
          <Choice label={unit + " liée"} value={page?.id ?? "none"}
            options={[{ id: "none", name: beat.pageId && !page ? unit + " retirée · à replacer" : "À placer" }, ...pages]}
            onChange={id => board.patch(beat.id, { pageId: id === "none" ? undefined : id })} />
        </div>
        {page ? <Button variant="outline" className="w-full cursor-pointer rounded-md" onClick={() => author.show("pages", page.id)}>
          <MessagesSquare /> Voir les dialogues de la scène <ArrowUpRight />
        </Button> :
          <Button variant="outline" className="w-full cursor-pointer rounded-md" disabled={pages.length >= maxComicPages}
            onClick={() => editor.stageBeat(beat.id)}>
            <FilePlus2 />{webtoon ? "Créer une séquence pour la carte" : "Créer une page pour la carte"}
          </Button>}
      </>}
    </section>
  );
}
