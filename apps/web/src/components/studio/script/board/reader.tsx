import { useState } from "react";
import { ArrowRight, ChevronLeft, Pencil, X } from "lucide-react";
import { normalizeSearchText } from "@my-better-t-app/backend/search-text";
import { cardText } from "@my-better-t-app/backend/story-content";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { scriptLines } from "@/lib/comic/script";
import { rightToLeft } from "@/lib/comic/spreads";
import { beatTitle, type Beat } from "@/lib/comic/story/plan";
import { IconButton } from "../../studio-controls";
import { CardContent } from "../content/card-content";
import { colors } from "./palette";
import type { Board } from "./use-board";

function details(board: Board, beat: Beat) {
  const thread = board.plan.threads.find(t => t.id === beat.thread)!;
  const page = board.editor.comic.pages.find(p => p.id === beat.pageId);
  const position = board.series ? beat.chapter && "Chapitre " + beat.chapter : page?.name;
  return { page, color: colors[thread.color], label: [thread.name, position, beat.character].filter(Boolean).join(" · ") };
}

export function CardIndex({ board }: { board: Board }) {
  const [query, search] = useState("");
  const needle = normalizeSearchText(query);
  const beats = board.plan.beats.map(beat => ({ beat, ...details(board, beat) }))
    .filter(({ beat, label }) => !needle || normalizeSearchText([beat.title, beat.type, label, cardText(beat.body)].join(" ")).includes(needle))
    .sort((a, b) => a.beat.x - b.beat.x || a.beat.y - b.beat.y);
  return (
    <>
      <div className="sticky -top-4 z-10 space-y-2 bg-card pb-1">
        <div className="flex items-center justify-between">
          <h3 className="font-semibold">Cartes · {beats.length}</h3>
          <IconButton label="Fermer la recherche" onClick={board.search}><X /></IconButton>
        </div>
        <Input type="search" autoFocus aria-label="Rechercher une carte" placeholder="Personnage, carte, fil, scène…"
          className="rounded-md" value={query} onChange={event => search(event.currentTarget.value)}
          onKeyDown={event => {
            if (event.key === "Enter" && beats.length && !event.nativeEvent.isComposing) board.focus(beats[0].beat.id);
          }} />
      </div>
      {!beats.length && <p className="text-muted-foreground">Aucune carte trouvée.</p>}
      {beats.map(({ beat, color, label }) => (
        <button key={beat.id} type="button" className="block w-full cursor-pointer border-l-2 px-2 py-1 text-left hover:bg-muted"
          style={{ borderColor: color }} onClick={() => board.focus(beat.id)}>
          <span className="block truncate font-semibold">{beatTitle(beat)}</span>
          <span className="block truncate text-[11px] text-muted-foreground">{label} · {beat.type}</span>
        </button>
      ))}
    </>
  );
}

export function ThreadReader({ board, beat }: { board: Board; beat: Beat }) {
  const { trail, plan } = board;
  const { page, color, label } = details(board, beat);
  const lines = page ? scriptLines(page, rightToLeft(board.editor.comic)).filter(l => !l.layer.hidden && l.text.trim()) : [];
  const paths = plan.links.filter(link => link.from === beat.id);
  return (
    <>
      <div className="flex items-center justify-between">
        <Button size="sm" variant="ghost" className="-ml-2 cursor-pointer rounded-md" disabled={trail.length === 1}
          onClick={() => board.read(trail.slice(0, -1))}><ChevronLeft /> Revenir</Button>
        <span className="text-[11px] text-muted-foreground">Étape {trail.length}</span>
        <Button size="sm" variant="ghost" className="cursor-pointer rounded-md" onClick={() => board.focus(beat.id)}>
          <Pencil /> Modifier
        </Button>
      </div>
      <div className="space-y-1 border-l-2 pl-3 wrap-anywhere" style={{ borderColor: color }}>
        <p className="text-[11px] text-muted-foreground">{label}</p>
        <h3 className="text-base font-semibold">{beatTitle(beat)}</h3>
      </div>
      {beat.body && <div className="text-[13px] leading-relaxed whitespace-pre-wrap wrap-anywhere">
        <CardContent body={beat.body} />
      </div>}
      {page?.scene && <p className="text-[13px] leading-relaxed whitespace-pre-wrap wrap-anywhere">{page.scene}</p>}
      {lines.map(({ layer, text, speaker, reply }) => (
        <p key={layer.id + "/" + reply} className="rounded-md bg-muted px-3 py-2 leading-relaxed whitespace-pre-wrap wrap-anywhere">
          {speaker && <strong className="block text-[11px] text-muted-foreground">{speaker}</strong>}{text}
        </p>
      ))}
      <div className="space-y-2 border-t pt-3">
        <h4 className="font-semibold">{paths.length > 1 ? "Quel fil suivre ?" : paths.length ? "La suite" : "Fin de cette branche"}</h4>
        {!paths.length && <Button variant="outline" className="w-full cursor-pointer rounded-md" onClick={() => board.add(beat)}>Créer la suite</Button>}
        {paths.map(link => {
          const next = plan.beats.find(b => b.id === link.to)!;
          const previous = trail.indexOf(next.id);
          return (
            <button type="button" key={next.id} className="flex w-full cursor-pointer items-center gap-2 rounded-lg border p-2.5 text-left hover:bg-muted"
              onClick={() => board.read(previous < 0 ? [...trail, next.id] : trail.slice(0, previous + 1))}>
              <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: details(board, next).color }} />
              <span className="min-w-0 flex-1">
                <span className="block text-[11px] text-muted-foreground">{link.relation}{previous >= 0 && " · Retour à l’étape " + (previous + 1)}</span>
                <span className="block truncate font-medium">{beatTitle(next)}</span>
              </span>
              <ArrowRight className="size-3.5" />
            </button>
          );
        })}
      </div>
    </>
  );
}
