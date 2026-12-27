import { ArrowRight, BookOpen, Check, ChevronRight, FilePenLine, LayoutTemplate, Plus, Waypoints } from "lucide-react";
import { cardText } from "@my-better-t-app/backend/story-content";
import { Button } from "@/components/ui/button";
import { beatTitle } from "@/lib/comic/story/plan";
import { fromPages } from "@/lib/comic/story/templates";
import type { Board } from "./use-board";

export function PlannedScenes({ board }: { board: Board }) {
  if (!board.planned.length) return null;
  return (
    <div className="space-y-2 text-left">
      <h4 className="flex items-center gap-1.5 text-xs font-semibold">
        <Waypoints className="size-4 text-primary" /> Prévu dans la série · Ch. {board.author.series.chapter}
      </h4>
      <div className="divide-y rounded-xl border bg-card">
        {board.planned.map(item => {
          const linked = board.plan.beats.find(scene => scene.seriesBeatId === item.id);
          const label = linked ? "Voir la scène" : "Développer";
          return (
            <button key={item.id} type="button" aria-label={label + " · " + beatTitle(item)}
              onClick={() => linked ? board.focus(linked.id) : board.author.develop(item)}
              className="group flex w-full cursor-pointer items-center gap-3 px-3.5 py-3 text-left first:rounded-t-xl last:rounded-b-xl hover:bg-accent/50">
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[13px] font-semibold">{beatTitle(item)}</span>
                {item.body && <span className="mt-0.5 line-clamp-2 text-muted-foreground wrap-anywhere">{cardText(item.body)}</span>}
              </span>
              <span className="flex shrink-0 items-center gap-1 font-medium text-primary">
                {linked && <Check className="size-3.5" />}{label}<ArrowRight className="size-3.5" />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function StartFromPages({ board, compact }: { board: Board; compact?: boolean }) {
  const { comic } = board.editor;
  function start() {
    const pages = fromPages(comic, board.thread?.id ?? board.plan.threads[0].id);
    board.change(current => ({ ...current, ...pages }));
    board.focus(pages.beats[0].id);
  }
  const unit = comic.webtoon ? "séquence" : "page";
  const label = comic.pages.length === 1 ? `Partir de ma ${unit}` : `Partir de mes ${unit}s (${comic.pages.length})`;
  if (compact) return (
    <Button variant="link" className="h-auto cursor-pointer p-0 text-muted-foreground" onClick={start}>
      <BookOpen /> {label}
    </Button>
  );
  return (
    <button type="button" onClick={start} aria-label={label}
      className="flex w-full cursor-pointer items-center gap-3 rounded-xl border bg-card p-3.5 text-left hover:bg-muted">
      <BookOpen className="size-4.5 shrink-0 text-primary" />
      <span className="flex-1">
        <span className="block text-[13px] font-semibold">{label}</span>
        <span className="text-muted-foreground">Créer une carte par {unit} dans l’ordre de lecture.</span>
      </span>
      <ChevronRight className="size-4 text-muted-foreground" />
    </button>
  );
}

export function ResumeChapter({ board, templates }: { board: Board; templates: () => void }) {
  const summary = board.plan.summary.trim();
  return (
    <div className="m-auto w-full max-w-lg space-y-4 py-4">
      <h3 className="text-xl font-semibold tracking-tight @min-[640px]/board:text-2xl">Reprendre le chapitre</h3>
      {summary ? (
        <button type="button" aria-label="Reprendre le scénario" onClick={board.showOverview}
          className="flex w-full cursor-pointer items-start gap-3 rounded-xl border bg-card p-3.5 text-left hover:bg-muted">
          <FilePenLine className="mt-0.5 size-4.5 shrink-0 text-primary" />
          <span className="min-w-0 flex-1">
            <span className="block text-[13px] font-semibold">Reprendre le scénario</span>
            <span className="mt-1 line-clamp-3 leading-relaxed text-muted-foreground wrap-anywhere">{summary}</span>
          </span>
          <ChevronRight className="mt-0.5 size-4 text-muted-foreground" />
        </button>
      ) : <Button variant="outline" className="w-full cursor-pointer rounded-lg" onClick={board.showOverview}>
        <FilePenLine /> Écrire le scénario
      </Button>}
      {!board.panelOpen && <PlannedScenes board={board} />}
      <StartFromPages board={board} />
      <div className="flex flex-wrap items-center justify-center gap-1 text-muted-foreground">
        <Button variant="ghost" className="cursor-pointer rounded-md" onClick={templates}><LayoutTemplate /> Choisir un modèle</Button>
        <Button variant="ghost" className="cursor-pointer rounded-md" onClick={() => board.add()}><Plus /> Idée libre</Button>
      </div>
    </div>
  );
}
