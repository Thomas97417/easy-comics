import { useState } from "react";
import { maxBeats, maxLinks, maxThreads, threadColors } from "@my-better-t-app/backend/story-plan";
import { toast } from "@/components/ui/toast";
import type { ComicEditor } from "@/hooks/use-comic-editor";
import type { Point } from "@/lib/comic/geometry";
import {
  beatTitle, connect, nextBeat, patchBeat, removeBeat, type Beat, type PlanChange, type StoryThread, type StoryLink,
} from "@/lib/comic/story/plan";
import { useStory } from "../story-studio";
import { useSceneProgress } from "./use-scene-progress";

export type Board = ReturnType<typeof useBoard>;

export function useBoard(editor: ComicEditor) {
  const author = useStory();
  const series = author.view === "series";
  const progress = useSceneProgress(editor.comic, author);
  const history = series ? author.series : editor;
  const plan = series ? author.series.plan : author.chapter;
  const planned = !series && author.series.chapter ?
    author.series.plan.beats.filter(beat => beat.chapter === author.series.chapter) : [];
  const [threadId, pickThread] = useState<string>();
  const [source, linkFrom] = useState<string>();
  const [editing, editThread] = useState<string>();
  const [trail, setTrail] = useState<string[]>([]);
  const [searching, setSearching] = useState(false);
  const [frame, setFrame] = useState(0);
  const thread = plan.threads.find(item => item.id === threadId);
  const linking = plan.beats.find(item => item.id === source);
  const [selecting, setSelecting] = useState(false);
  const selection = plan.beats.filter(beat => author.focusIds.has(beat.id));
  const selectedIds = new Set(selection.map(beat => beat.id));
  const selected = selection.length === 1 ? selection[0] : undefined;
  const multiple = plan.beats.length > 0 && (selecting || selection.length > 1);
  const editingThread = plan.threads.find(t => t.id === editing);
  const overviewLabel = series ? "Résumé de l’intrigue" : "Scénario du chapitre";
  // La vue d’ensemble est repliée par défaut. Une action d’édition ouvre son propre panneau.
  const panelOpen = author.panel ?? !!(multiple || selected || searching || editingThread);
  const [centerSelection, setCenterSelection] = useState(true);
  const change = (update: PlanChange) => series ? author.series.change(update) : editor.updatePlan("chapter", update);
  const patch = (id: string, value: Partial<Beat>) => change(current => patchBeat(current, id, value));
  const redraw = () => setFrame(n => n + 1);

  function selectCards(ids: ReadonlySet<string>, intent: "select" | "inspect" | "navigate" | "overview" = "select", targetThread?: string) {
    // Le lasso et le déplacement respectent le volet replié. Un clic ouvre les détails sur place.
    const panel = intent === "overview" ? true : intent === "select" && !panelOpen ? false : undefined;
    setCenterSelection(intent === "navigate");
    setTrail([]);
    setSearching(false);
    linkFrom(undefined);
    editThread(undefined);
    author.setFocusIds(ids, panel);
    if (thread && (targetThread ? targetThread !== thread.id :
      plan.beats.some(b => ids.has(b.id) && b.thread !== thread.id))) pickThread(undefined);
  }
  function focus(id?: string, intent: "inspect" | "navigate" = "navigate", targetThread?: string) {
    setSelecting(false);
    selectCards(new Set(id ? [id] : []), intent, targetThread);
  }
  function showOverview() {
    setSelecting(false);
    selectCards(new Set(), "overview");
  }
  function toggleCard(id: string) {
    const ids = new Set(selectedIds);
    if (!ids.delete(id)) ids.add(id);
    selectCards(ids);
  }
  function read(path?: string[]) {
    const options = thread ? plan.beats.filter(b => b.thread === thread.id) : plan.beats;
    const first = selected ?? options.find(b => !plan.links.some(link => link.to === b.id)) ?? options[0] ?? plan.beats[0];
    const next = path ?? [first.id];
    focus(next.at(-1));
    setTrail(next);
  }
  function search() {
    focus();
    setSearching(!searching);
  }
  function select(id?: string, start = linking) {
    if (!start || !id || start.id === id) return focus(id, "inspect");
    if (plan.links.length >= maxLinks) return toast.error("Nombre de liens maximal atteint.");
    const relation = start.type === "Question" || start.type === "Indice" ? "Résout" : "Puis";
    const exists = plan.links.some(l => l.from === start.id && l.to === id);
    if (!exists) change(current => connect(current, { from: start.id, to: id, relation }));
    focus(start.id, "inspect");
  }
  function add(after?: Beat, type: Beat["type"] = after ? "Scène" : "Idée", position?: Point) {
    if (plan.beats.length >= maxBeats || (after && plan.links.length >= maxLinks))
      return toast.error("La trame a atteint sa limite de cartes ou de liens.");
    const resolve = (after?.type === "Question" || after?.type === "Indice") &&
      (type === "Révélation" || type === "Résolution");
    const beat = nextBeat(plan, after, {
      thread: after?.thread ?? thread?.id ?? plan.threads[0].id,
      type, ...position,
    });
    change(current => {
      const updated = { ...current, beats: [...current.beats, beat] };
      return after ? connect(updated, { from: after.id, to: beat.id, relation: resolve ? "Résout" : "Puis" }) : updated;
    });
    focus(beat.id, position ? "inspect" : "navigate", beat.thread);
  }
  function addThread() {
    if (plan.threads.length >= maxThreads) return;
    const index = plan.threads.length;
    const item = { id: crypto.randomUUID(), name: "Fil " + (index + 1), color: threadColors[index % threadColors.length] };
    change(current => ({ ...current, threads: [...current.threads, item] }));
    focus();
    pickThread(item.id);
    editThread(item.id);
  }
  function updateThread(id: string, values: Partial<StoryThread>) {
    change(current => ({ ...current, threads: current.threads.map(t => t.id === id ? { ...t, ...values } : t) }));
  }
  function unlink(link: StoryLink) {
    change(current => ({ ...current, links: current.links.filter(l => l.from !== link.from || l.to !== link.to) }));
  }
  function ask(idea?: Beat, dialogue = false) {
    const target = series ? "de la série" : "du chapitre";
    const page = idea?.pageId ? editor.comic.pages.findIndex(p => p.id === idea.pageId) + 1 : 0;
    const position = dialogue && page ? " de la " + (editor.comic.webtoon ? "séquence " : "page ") + page : "";
    const prompt = idea
      ? (dialogue ? "Propose deux versions du dialogue" + position : "Imagine trois suites différentes, avec leur conséquence sur les autres fils")
        + " pour « " + beatTitle(idea) + " » dans la trame " + target + "."
      : "Vérifie la cohérence de la trame " + target + ". Repère les promesses sans résolution et les ruptures de rythme. Propose des pistes précises.";
    author.ask(prompt + " Réponds sans modifier les planches.", page ? idea?.pageId : undefined);
  }
  return {
    editor, author, plan, planned, series, history, change, patch, selected, focus, select, linking, linkFrom, thread, pickThread,
    selection, selectedIds, selectCards, toggleCard, selecting, multiple, centerSelection,
    panelOpen, togglePanel: () => author.setFocusIds(author.focusIds, !panelOpen), overviewLabel, showOverview, progress,
    toggleSelection: () => { linkFrom(undefined); author.setFocusIds(author.focusIds); setSelecting(!selecting); },
    selectAll: () => selectCards(new Set(plan.beats.map(beat => beat.id))),
    searching, search, read, trail: selected && trail.at(-1) === selected.id ? trail : [],
    editing: editingThread, editThread, updateThread, addThread, add, unlink, ask, frame, redraw,
    remove: (beat: Beat) => { change(current => removeBeat(current, beat.id)); focus(); },
  };
}
