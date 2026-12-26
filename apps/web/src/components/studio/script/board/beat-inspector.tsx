import { lazy, Suspense } from "react";
import { beatTypes, relations, type Beat } from "@my-better-t-app/backend/story-plan";
import { ArrowDownRight, ArrowUpRight, ChevronDown, ChevronLeft, Link2, Plus, Sparkles, Trash2, Unlink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { beatTitle, connect } from "@/lib/comic/story/plan";
import { TextField } from "../../inspector-fields";
import { IconButton } from "../../studio-controls";
import { CardDimensions } from "./card-size";
import { Choice } from "./choices";
import { CharacterField } from "../character-field";
import { Destination } from "./destination";
import type { Board } from "./use-board";

type Props = { board: Board; beat: Beat };
const CardEditor = lazy(() => import("../content/card-editor"));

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
      <Suspense fallback={<div className="h-44 animate-pulse rounded-lg bg-muted" />}>
        <CardEditor value={beat.body} onCommit={body => patch({ body })} />
      </Suspense>
      <div className="grid grid-cols-2 gap-2">
        <Choice label="Type de carte" options={beatTypes} value={beat.type} onChange={type => patch({ type })} />
        <Choice label="Fil narratif" options={board.plan.threads} value={beat.thread} onChange={thread => patch({ thread })} />
      </div>
      <CharacterField label="Personnage ou point de vue" value={beat.character} maxLength={120}
        placeholder="Personnage ou point de vue" onCommit={character => patch({ character })} />
      <Destination board={board} beat={beat} />
      <Connections board={board} beat={beat} />
      <div className="flex flex-wrap gap-1 border-t pt-3">
        <Button variant="ghost" size="sm" className="cursor-pointer rounded-md text-primary" onClick={() => board.ask(beat)}>
          <Sparkles /> Explorer des pistes
        </Button>
        {!board.series && <Button variant="ghost" size="sm" className="cursor-pointer rounded-md text-primary"
          onClick={() => board.ask(beat, true)}>Dialogues IA</Button>}
      </div>
      <details className="group border-t pt-2.5">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-2 font-medium text-muted-foreground hover:text-foreground">
          Taille de la carte <ChevronDown className="size-3.5 group-open:rotate-180" />
        </summary>
        <div className="pt-2"><CardDimensions beat={beat} patch={patch} /></div>
      </details>
    </>
  );
}
