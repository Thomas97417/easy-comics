import { maxThreads } from "@my-better-t-app/backend/story-plan";
import { Check, GitBranch, PanelBottomClose, PanelBottomOpen, PanelRightClose, PanelRightOpen, Pencil, Plus, Redo2, Save, Undo2 } from "lucide-react";
import { useId } from "react";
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

function Tools({ board, panelId }: { board: Board; panelId: string }) {
  const { plan, history, author, series } = board;
  const sync = author.series;
  const label = board.multiple ? "Sélection" : board.searching ? "Recherche" : board.trail.length ? "Lecture" :
    board.selected ? "Détails de la carte" : board.editing ? "Fil narratif" : board.overviewLabel;
  const action = (board.panelOpen ? "Replier" : "Déplier") + " · " + label;
  const SideIcon = board.panelOpen ? PanelRightClose : PanelRightOpen;
  const BottomIcon = board.panelOpen ? PanelBottomClose : PanelBottomOpen;
  return (
    <div className="flex items-center gap-1 border-b bg-card px-2 py-2 @min-[640px]/board:gap-3 @min-[640px]/board:px-4">
      <Button className="cursor-pointer rounded-md font-semibold" onClick={() => board.add()}>
        <Plus /> <span className="@max-[640px]/board:hidden">Nouvelle</span> carte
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
        <GitBranch /><span className="@max-[640px]/board:hidden">Nouveau fil</span>
      </Button>
      {series && sync.shared && (
        <Button size="sm" variant="outline" disabled={!sync.dirty || sync.saving || sync.conflict}
          className={cn("rounded-md @max-[640px]/board:size-8 @max-[640px]/board:px-0", !sync.dirty && "@max-[640px]/board:hidden")}
          onClick={() => void sync.commit()}>
          {sync.dirty ? <><Save className="@min-[640px]/board:hidden" /><span className="@max-[640px]/board:sr-only">{sync.saving ? "Enregistrement…" : "Enregistrer"}</span></> :
            <><Check /> <span className="@max-[1280px]/board:hidden">Intrigue enregistrée</span><span className="@min-[1280px]/board:hidden">Intrigue</span></>}
        </Button>
      )}
      <div className="flex border-l pl-1">
        <IconButton label="Annuler" disabled={!history.canUndo} onClick={() => history.undo()}><Undo2 /></IconButton>
        <IconButton label="Rétablir" disabled={!history.canRedo} onClick={() => history.redo()}><Redo2 /></IconButton>
      </div>
      <Button type="button" variant="outline" aria-label={action} title={action}
        aria-expanded={board.panelOpen} aria-controls={panelId} onClick={board.togglePanel}
        className="cursor-pointer rounded-md aria-expanded:border-primary/40 aria-expanded:bg-accent @max-[1024px]/board:size-8 @max-[1024px]/board:px-0">
        <SideIcon className="@max-[768px]/board:hidden" /><BottomIcon className="@min-[768px]/board:hidden" />
        <span className="@max-[1024px]/board:hidden">{label}</span>
      </Button>
    </div>
  );
}

export function StoryBoard({ editor }: { editor: ComicEditor }) {
  const board = useBoard(editor);
  const panelId = useId();
  const { series: sync } = board.author;
  const { plan, multiple, panelOpen } = board;
  if (board.series && (sync.loading || sync.seriesId && !sync.shared)) {
    return <p className="m-auto max-w-sm p-5 text-center text-muted-foreground">
      {sync.loading ? "Chargement de la série…" : "Trame partagée indisponible. Vérifie ton compte et la synchronisation de la série."}
    </p>;
  }
  return (
    <div className="@container/board flex min-h-0 min-w-0 flex-1 flex-col" onKeyDown={event => {
      if (event.defaultPrevented || event.nativeEvent.isComposing || !plan.beats.length ||
        (event.target as Element).closest("input, textarea, select, [contenteditable], [role=menu], [role=listbox]")) return;
      if (multiple && event.key === "Escape") board.focus();
      else if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "a") board.selectAll();
      else return;
      event.preventDefault();
      event.stopPropagation();
    }}>
      <Tools board={board} panelId={panelId} />
      {board.series && (sync.conflict || sync.error) && (
        <div role="alert" className="flex flex-wrap items-center gap-2 border-b bg-accent px-4 py-2">
          {sync.conflict ? "La série a changé ailleurs. Exporte ta version avant de la remplacer." : sync.error}
          {sync.conflict && <Button variant="outline" className="rounded-md" onClick={sync.reset}>Recharger la version partagée</Button>}
        </div>
      )}
      <div className="relative isolate min-h-0 flex-1 overflow-hidden bg-surround [--panel-height:51%] [--panel-width:292px] @min-[1024px]/board:[--panel-width:304px] @min-[1280px]/board:[--panel-width:320px]"
        style={{ backgroundImage: "radial-gradient(circle, color-mix(in srgb,var(--foreground) 12%,transparent) 1px, transparent 1px)", backgroundSize: "20px 20px" }}>
        <StoryCanvas board={board} />
        <aside id={panelId} hidden={!panelOpen} key={multiple ? "selection" : board.selected?.id ?? board.editing?.id ?? "overview"} aria-label="Écriture du scénario"
          className="studio-scroll-area absolute inset-x-0 bottom-0 z-30 h-(--panel-height) space-y-3 overflow-y-auto overscroll-contain border-t bg-card p-4 shadow-xl @min-[768px]/board:left-auto @min-[768px]/board:h-full @min-[768px]/board:w-(--panel-width) @min-[768px]/board:border-t-0 @min-[768px]/board:border-l">
          {multiple ? <SelectionDetails board={board} /> : board.searching ? <CardIndex board={board} /> : board.selected ?
            board.trail.length ? <ThreadReader board={board} beat={board.selected} /> : <BeatInspector board={board} beat={board.selected} /> :
            (panelOpen || board.editing) && <Overview board={board} />}
        </aside>
      </div>
    </div>
  );
}
