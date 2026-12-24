import { maxThreads } from "@my-better-t-app/backend/story-plan";
import { Check, GitBranch, Pencil, Plus, Redo2, Undo2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import { cn } from "@/lib/utils";
import { IconButton } from "../../studio-controls";
import { BeatInspector } from "./beat-inspector";
import { SelectionDetails } from "./card-selection";
import { colors } from "./palette";
import { Overview } from "./overview";
import { CardIndex, ThreadReader } from "./reader";
import { StoryCanvas } from "./story-canvas";
import { useBoard, type Board } from "./use-board";

function Tools({ board }: { board: Board }) {
  const { plan, history, author, series } = board;
  const sync = author.series;
  return (
    <div className="flex items-center gap-2 border-b bg-card px-3 py-2 sm:gap-3 sm:px-4">
      <Button className="cursor-pointer rounded-md font-semibold" onClick={() => board.add()}>
        <Plus /> <span className="max-sm:hidden">Nouvelle</span> carte
      </Button>
      <div className="studio-scroll-area flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
        {plan.threads.map(item => (
          <div key={item.id} className={cn("flex shrink-0 items-center rounded-md border border-transparent hover:bg-muted",
            board.thread?.id === item.id && "border-border bg-muted")}>
            <button type="button" className="flex cursor-pointer items-center gap-1.5 px-2 py-1.5"
              aria-pressed={board.thread?.id === item.id} title="Isoler ce fil"
              onClick={() => { board.focus(); board.pickThread(board.thread?.id === item.id ? undefined : item.id); }}>
              <span className="size-2.5 rounded-full" style={{ backgroundColor: colors[item.color] }} />
              <span className="max-w-32 truncate font-medium">{item.name}</span>
            </button>
            <IconButton size="icon-xs" label={`Modifier le fil · ${item.name}`} onClick={() => {
              board.focus(); board.pickThread(item.id); board.editThread(item.id);
            }}><Pencil /></IconButton>
          </div>
        ))}
      </div>
      <Button size="sm" variant="ghost" aria-label="Nouveau fil" title="Nouveau fil"
        className="cursor-pointer rounded-md px-2" disabled={plan.threads.length >= maxThreads} onClick={board.addThread}>
        <GitBranch /><span className="max-sm:hidden">Nouveau fil</span>
      </Button>
      {series && sync.shared && (
        <Button size="sm" variant="outline" className="cursor-pointer rounded-md" disabled={!sync.dirty || sync.saving || sync.conflict}
          onClick={() => void sync.commit()}>{sync.saving ? "Enregistrement…" : sync.dirty ? "Enregistrer" : <><Check /> Série</>}</Button>
      )}
      <div className="flex border-l pl-1">
        <IconButton label="Annuler" disabled={!history.canUndo} onClick={() => history.undo()}><Undo2 /></IconButton>
        <IconButton label="Rétablir" disabled={!history.canRedo} onClick={() => history.redo()}><Redo2 /></IconButton>
      </div>
    </div>
  );
}

export function StoryBoard({ editor }: { editor: ComicEditor }) {
  const board = useBoard(editor);
  const { series: sync } = board.author;
  const { plan } = board;
  const multiple = plan.beats.length > 0 && (board.selecting || board.selection.length > 1);
  if (board.series && (sync.loading || sync.seriesId && !sync.shared)) {
    return <p className="m-auto max-w-sm p-5 text-center text-muted-foreground">
      {sync.loading ? "Chargement de la série…" : "Trame partagée indisponible. Vérifie ton compte et la synchronisation de la série."}
    </p>;
  }
  return (
    <div className="flex min-h-0 min-w-0 flex-1 flex-col" onKeyDown={event => {
      if (event.defaultPrevented || event.nativeEvent.isComposing || !plan.beats.length ||
        (event.target as Element).closest("input, textarea, select, [contenteditable], [role=menu], [role=listbox]")) return;
      if (multiple && event.key === "Escape") board.focus();
      else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") board.selectAll();
      else return;
      event.preventDefault();
      event.stopPropagation();
    }}>
      <Tools board={board} />
      {board.series && (sync.conflict || sync.error) && (
        <div role="alert" className="flex flex-wrap items-center gap-2 border-b bg-accent px-4 py-2">
          {sync.conflict ? "La série a changé ailleurs. Exporte ta version avant de la remplacer." : sync.error}
          {sync.conflict && <Button variant="outline" className="rounded-md" onClick={sync.reset}>Recharger la version partagée</Button>}
        </div>
      )}
      <div className="grid min-h-0 flex-1 grid-cols-1 grid-rows-[minmax(0,1fr)_minmax(0,34%)] md:grid-cols-[minmax(0,1fr)_300px] md:grid-rows-1 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="@container relative isolate min-h-0 overflow-hidden bg-surround"
          style={{ backgroundImage: "radial-gradient(circle, color-mix(in srgb,var(--foreground) 12%,transparent) 1px, transparent 1px)", backgroundSize: "20px 20px" }}>
          <StoryCanvas board={board} />
          {!!plan.beats.length && <span className="pointer-events-none absolute right-4 bottom-5 text-[11px] text-muted-foreground @max-[572px]:hidden">
            {plan.beats.length} carte{plan.beats.length > 1 && "s"} · {plan.links.length} lien{plan.links.length > 1 && "s"}
          </span>}
        </div>
        <aside key={multiple ? "selection" : board.selected?.id ?? board.editing?.id ?? "overview"} aria-label="Écriture du scénario"
          className="studio-scroll-area min-h-0 space-y-3 overflow-y-auto overscroll-contain border-t bg-card p-4 md:border-t-0 md:border-l">
          {multiple ? <SelectionDetails board={board} /> : board.searching ? <CardIndex board={board} /> : board.selected ?
            board.trail.length ? <ThreadReader board={board} beat={board.selected} /> : <BeatInspector board={board} beat={board.selected} /> :
            <Overview board={board} />}
        </aside>
      </div>
    </div>
  );
}
