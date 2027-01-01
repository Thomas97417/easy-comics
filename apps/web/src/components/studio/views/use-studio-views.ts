import { useEffect, useState } from "react";
import { useResizeMeasurement } from "@/hooks/use-resize-measurement";
import { clamp } from "@/lib/comic/geometry";

export const viewOrder = ["chat", "canvas", "script", "preview"] as const;
export type StudioView = typeof viewOrder[number];
type Pair = { main: StudioView; left: StudioView };
type Layout = { main: StudioView; left?: StudioView; restore?: Pair };
type History = { entries: Layout[]; index: number };

const splitWidth = 720;
const measureWidth = (element: HTMLDivElement) => element.clientWidth;

function companionForChat(history: History, tabs: StudioView[]) {
  for (let i = history.index; i >= 0; i--) {
    const { main, left } = history.entries[i];
    if (main !== "chat" && tabs.includes(main)) return main;
    if (left && left !== "chat" && tabs.includes(left)) return left;
  }
  return tabs.find(id => id !== "chat") ?? "canvas";
}

function visit(history: History, next: Layout): History {
  const { entries, index } = history;
  const current = entries[index];
  if (current.main === next.main && current.left === next.left && current.restore === next.restore) return history;
  const recent = entries.slice(Math.max(0, index - 48), index + 1);
  return { entries: [...recent, next], index: recent.length };
}

export function useStudioViews(conversation?: string | null, initial: StudioView = "canvas") {
  const [ref, width] = useResizeMeasurement(measureWidth, 0);
  const [history, setHistory] = useState<History>({
    entries: [{ main: conversation === undefined ? initial : "chat" }], index: 0,
  });
  const [closed, setClosed] = useState<StudioView[]>([]);
  const [share, setShare] = useState(0.44);
  const layout = history.entries[history.index];
  const canSplit = width >= splitWidth;
  const { main } = layout;
  const left = canSplit ? layout.left : undefined;
  const showing = (view: StudioView) => main === view || left === view;
  const tabs = viewOrder.filter(id => !closed.includes(id) || showing(id));
  const chatPartner = companionForChat(history, tabs);
  const restore = layout.restore && tabs.includes(layout.restore.left) && tabs.includes(layout.restore.main)
    ? layout.restore : undefined;
  const min = 344;
  const max = width - min - 1;
  const value = left ? clamp(Math.round(width * share), min, max) : 0;
  const canvasWidth = left === "canvas" ? value : left && main === "canvas" ? width - value - 1 : width;
  const columns = left ? value + "px 1px minmax(0,1fr)" : undefined;

  // Les raccourcis, l’historique et les liens directs peuvent rouvrir un onglet fermé.
  function open(next: Layout) {
    setClosed(previous => previous.filter(id => id !== next.left && id !== next.main));
    setHistory(previous => visit(previous, next));
  }
  function move(step: -1 | 1) {
    const index = history.index + step;
    const next = history.entries[index];
    if (!next) return;
    setClosed(previous => previous.filter(id => id !== next.left && id !== next.main));
    setHistory({ ...history, index });
  }
  function single(view: StudioView) {
    open({ main: view });
  }
  function maximize(view: StudioView) {
    if (left) open({ main: view, restore: { left, main } });
  }
  function reveal(view: StudioView) {
    if (!showing(view)) open({ left, main: view, restore });
  }
  function pin(view: StudioView) {
    if (view === "chat") return open({ left: view, main: chatPartner });
    const other = main !== view ? main : left ?? (view === "canvas" ? "chat" : "canvas");
    open({ left: view, main: other });
  }
  function inspectCanvas() {
    if (showing("canvas")) return;
    if (canSplit && showing("chat")) open({ left: "chat", main: "canvas" });
    else reveal("canvas");
  }
  function close(view: StudioView) {
    single(left ? (view === left ? main : left) : "canvas");
  }
  function dismiss(view: StudioView) {
    if (view === "chat" || view === left) return;
    if (view === main) {
      const available = tabs.filter(id => id !== left);
      const index = available.indexOf(view);
      const neighbor = available[index + 1] ?? available[index - 1];
      if (neighbor) reveal(neighbor);
      else close(view);
    }
    setClosed(previous => [...previous, view]);
  }

  useEffect(() => {
    if (conversation === undefined) return;
    setHistory(previous => {
      const current = previous.entries[previous.index];
      if (current.main === "chat" || (current.left === "chat" && ref.current && measureWidth(ref.current) >= splitWidth)) {
        return previous;
      }
      return visit(previous, current.left === "chat" ? { main: "chat" } : { ...current, main: "chat" });
    });
  }, [conversation, ref]);

  return {
    ref, columns, canvasWidth, resize: { min, max, value, onResize: (next: number) => setShare(next / width) },
    left, main, tabs, showing, canSplit, single, reveal, pin, close, inspectCanvas, dismiss, maximize,
    chatPartner, maximized: !!restore, split: () => restore ? open(restore) : pin("chat"),
    back: history.index > 0 ? () => move(-1) : undefined,
    forward: history.index + 1 < history.entries.length ? () => move(1) : undefined,
  };
}

export type StudioViews = ReturnType<typeof useStudioViews>;
