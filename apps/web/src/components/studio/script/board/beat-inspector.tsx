import { lazy, Suspense, useContext } from "react";
import { maxComicPages } from "@my-better-t-app/backend/comic-file";
import { beatTypes, relations, type Beat } from "@my-better-t-app/backend/story-plan";
import { ArrowDownRight, ArrowUpRight, ChevronLeft, FilePlus2, Link2, Plus, Sparkles, Trash2, Unlink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { beatTitle, connect } from "@/lib/comic/story/plan";
import { TextField } from "../../inspector-fields";
import { IconButton } from "../../studio-controls";
import { CardDimensions } from "./card-size";
import { Choice } from "./choices";
import { ChapterJump } from "../use-chapter-navigation";
import type { Board } from "./use-board";

type Props = { board: Board; beat: Beat };
const CardEditor = lazy(() => import("../content/card-editor"));

function Destination({ board, beat }: Props) {
  const { editor, author } = board;
  const jump = useContext(ChapterJump);
  const { pages, webtoon } = editor.comic;
  const page = pages.find(p => p.id === beat.pageId);
  const unit = webtoon ? "Séquence" : "Page";
  const origin = author.series.plan.beats.find(b => b.id === beat.seriesBeatId);
  if (board.series) return (
    <div className="space-y-2">
      <span>Chapitre prévu</span>
      <div className="flex items-center gap-1">
        <TextField label="Chapitre prévu" value={beat.chapter?.toString() ?? ""} placeholder="N° de chapitre" maxLength={4}
          onCommit={value => {
            const chapter = value.trim() ? Number(value) : undefined;
            if (chapter === undefined || Number.isInteger(chapter) && chapter > 0 && chapter <= 9999)
              board.patch(beat.id, { chapter });
          }} />
        {jump && beat.chapter && <IconButton label={`Ouvrir le chapitre ${beat.chapter}`} onClick={() => jump(beat.chapter!)}>
          <ArrowUpRight />
        </IconButton>}
      </div>
      <Button variant="outline" className="w-full cursor-pointer rounded-md" onClick={() => author.develop(beat)}>
        {author.chapter.beats.some(b => b.seriesBeatId === beat.id) ? "Voir la carte du chapitre" : "Développer dans ce chapitre"}
        <ArrowUpRight />
      </Button>
    </div>
  );
  return (
    <div className="space-y-1.5">
      {origin && (
        <button type="button" className="flex w-full cursor-pointer items-center gap-1 text-primary"
          onClick={() => author.show("series", origin.id)}>
          <ArrowUpRight className="size-3.5 shrink-0" /><span className="truncate">Série · {beatTitle(origin)}</span>
        </button>
      )}
      <span className="font-medium">{unit} du chapitre</span>
      <div className="flex items-center gap-1">
        <Choice label={unit + " liée"} value={page?.id ?? "none"}
          options={[{ id: "none", name: beat.pageId && !page ? "Page retirée · à replacer" : "À placer" }, ...pages]}
          onChange={id => board.patch(beat.id, { pageId: id === "none" ? undefined : id })} />
        {page ? <IconButton label="Voir les dialogues de la scène" onClick={() => author.show("pages", page.id)}>
          <ArrowUpRight />
        </IconButton> :
          <IconButton disabled={pages.length >= maxComicPages} label={webtoon ? "Créer une séquence pour la carte" : "Créer une page pour la carte"}
            onClick={() => editor.stageBeat(beat.id)}><FilePlus2 /></IconButton>}
      </div>
    </div>
  );
}

function Connections({ board, beat }: Props) {
  const { plan, focus, linkFrom } = board;
  const links = plan.links.filter(link => link.from === beat.id || link.to === beat.id);
  return (
    <div className="space-y-2 border-t pt-3">
      <div className="flex items-center justify-between">
        <h4 className="font-semibold">Liens · {links.length}</h4>
        <Button size="sm" variant="ghost" className="cursor-pointer rounded-md"
          onClick={() => linkFrom(board.linking ? undefined : beat.id)}><Link2 /> {board.linking ? "Annuler" : "Relier"}</Button>
      </div>
      {links.map(link => {
        const outgoing = link.from === beat.id;
        const other = plan.beats.find(item => item.id === (outgoing ? link.to : link.from))!;
        const Arrow = outgoing ? ArrowUpRight : ArrowDownRight;
        return (
          <div className="grid grid-cols-[minmax(0,1fr)_112px_auto] items-center gap-1" key={JSON.stringify([link.from, link.to])}>
            <button type="button" className="flex min-w-0 cursor-pointer items-center gap-1 hover:underline"
              title={outgoing ? "Vers " + beatTitle(other) : "Depuis " + beatTitle(other)} onClick={() => focus(other.id)}>
              <Arrow className="size-3.5 shrink-0 text-muted-foreground" />
              <span className="truncate">{beatTitle(other)}</span>
            </button>
            <Choice label={`${outgoing ? "Lien vers" : "Lien depuis"} ${beatTitle(other)}`} value={link.relation} options={relations}
              onChange={relation => board.change(current => connect(current, { ...link, relation }))} />
            <IconButton size="icon-sm" label={`Délier ${outgoing ? "vers" : "depuis"} ${beatTitle(other)}`} onClick={() => board.unlink(link)}><Unlink /></IconButton>
          </div>
        );
      })}
      <Button className="w-full cursor-pointer rounded-md" variant="outline" onClick={() => board.add(beat)}>
        <Plus /> Créer la suite
      </Button>
      {(beat.type === "Question" || beat.type === "Indice") && (
        <Button className="w-full cursor-pointer rounded-md" variant="outline" onClick={() => board.add(beat, "Révélation")}>
          <Plus /> Préparer une révélation
        </Button>
      )}
    </div>
  );
}

export function BeatInspector({ board, beat }: Props) {
  const patch = (value: Partial<Beat>) => board.patch(beat.id, value);
  return (
    <>
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="sm" className="-ml-2 cursor-pointer rounded-md" onClick={board.showOverview}>
          <ChevronLeft /> Vue d’ensemble
        </Button>
        <IconButton label="Supprimer la carte" onClick={() => board.remove(beat)}><Trash2 /></IconButton>
      </div>
      <TextField label="Titre de la carte" value={beat.title} maxLength={140} placeholder="Donner un titre…"
        autoFocus={!beat.title && !beat.body} className="h-10 text-sm font-semibold" onCommit={title => patch({ title })} />
      <div className="grid grid-cols-2 gap-2">
        <Choice label="Type de carte" options={beatTypes} value={beat.type} onChange={type => patch({ type })} />
        <Choice label="Fil narratif" options={board.plan.threads} value={beat.thread} onChange={thread => patch({ thread })} />
      </div>
      <TextField label="Personnage ou point de vue" value={beat.character} maxLength={120}
        placeholder="Personnage ou point de vue" onCommit={character => patch({ character })} />
      <Suspense fallback={<div className="h-44 animate-pulse rounded-lg bg-muted" />}>
        <CardEditor value={beat.body} onCommit={body => patch({ body })} />
      </Suspense>
      <CardDimensions beat={beat} patch={patch} />
      <Destination board={board} beat={beat} />
      <Connections board={board} beat={beat} />
      <div className="flex flex-wrap gap-1 border-t pt-3">
        <Button variant="ghost" size="sm" className="cursor-pointer rounded-md text-primary" onClick={() => board.ask(beat)}>
          <Sparkles /> Explorer des pistes
        </Button>
        {!board.series && <Button variant="ghost" size="sm" className="cursor-pointer rounded-md text-primary"
          onClick={() => board.ask(beat, true)}>Dialogues IA</Button>}
      </div>
    </>
  );
}
