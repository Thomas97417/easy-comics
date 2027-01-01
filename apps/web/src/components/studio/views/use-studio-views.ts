import { useLayoutEffect, useState } from "react";
import { useResizeMeasurement } from "@/hooks/use-resize-measurement";
import { clamp } from "@/lib/comic/geometry";
import { moveById } from "@/lib/comic/order";
import { studioSessionKey } from "@/lib/comic/studio-session";
import {
  dismissView, initialViews, moveView, visit, type StudioView, type ViewHistory, type ViewLayout,
} from "@/lib/comic/studio-views";
import { writeLocalValue } from "@/lib/local-storage";

const splitWidth = 720;
const measureWidth = (element: HTMLDivElement) => element.clientWidth;

function lastOtherView({ entries, index, tabs }: ViewHistory, view: StudioView) {
  for (let i = index; i >= 0; i--) {
    const { main, left } = entries[i];
    if (main !== view && tabs.includes(main)) return main;
    if (left && left !== view && tabs.includes(left)) return left;
  }
  return tabs.find(id => id !== view) ?? "canvas";
}

type Options = {
  draftKey: string;
  ownerId?: string;
  conversation?: string | null;
  initial?: StudioView;
};

export function useStudioViews({ draftKey, ownerId, conversation, initial = "canvas" }: Options) {
  const [ref, width] = useResizeMeasurement(measureWidth, 0);
  const key = `${studioSessionKey(ownerId)}:views:${draftKey}`;
  const [history, setHistory] = useState(() => initialViews(key, initial, conversation !== undefined));
  const [focus, setFocus] = useState(conversation);
  const [share, setShare] = useState(0.44);
  const { tabs, entries, index } = history;
  const layout = entries[index];
  const canSplit = width >= splitWidth;
  const { main } = layout;
  const left = canSplit ? layout.left : undefined;
  const showing = (view: StudioView) => main === view || left === view;
  const chatPartner = lastOtherView(history, "chat");
  const restore = layout.restore && tabs.includes(layout.restore.left) && tabs.includes(layout.restore.main)
    ? layout.restore : undefined;
  const min = 344;
  const max = width - min - 1;
  const value = left ? clamp(Math.round(width * share), min, max) : 0;
  const canvasWidth = left === "canvas" ? value : left && main === "canvas" ? width - value - 1 : width;
  const columns = left ? value + "px 1px minmax(0,1fr)" : undefined;

  // Conserver la paire même quand l’écran est momentanément trop étroit pour la montrer.
  useLayoutEffect(() => {
    writeLocalValue(key, JSON.stringify({ tabs, main, left: layout.left }));
  }, [key, tabs, main, layout.left]);

  function open(next: ViewLayout) {
    setHistory(previous => visit(previous, next));
  }
  function move(step: -1 | 1) {
    setHistory(previous => moveView(previous, step));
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
  function finishScript() {
    const other = left === "script" ? main : left;
    open({ main: "canvas", left: other === "canvas" ? undefined : other });
  }
  function leavePreview() {
    single(lastOtherView(history, "preview"));
  }
  function dismiss(view: StudioView) {
    setHistory(previous => dismissView(previous, view));
  }
  function reorder(view: StudioView, target: StudioView | -1 | 1) {
    setHistory(previous => {
      const movable = left ? previous.tabs.filter(id => id !== left) : previous.tabs;
      const ordered = moveById(movable, view, target);
      if (ordered === movable) return previous;
      // Garder la place du volet épinglé quand on quitte la vue partagée.
      if (left) ordered.splice(previous.tabs.indexOf(left), 0, left);
      return { ...previous, tabs: ordered };
    });
  }

  // Un nouveau lien vers une conversation prime sur la vue mémorisée du projet.
  if (focus !== conversation) {
    setFocus(conversation);
    if (conversation !== undefined) reveal("chat");
  }

  return {
    ref, columns, canvasWidth, resize: { min, max, value, onResize: (next: number) => setShare(next / width) },
    left, main, tabs, showing, canSplit, single, reveal, pin, finishScript, leavePreview, inspectCanvas, dismiss, maximize, reorder,
    chatPartner, maximized: !!restore, split: () => restore ? open(restore) : pin("chat"),
    back: index > 0 ? () => move(-1) : undefined,
    forward: index + 1 < entries.length ? () => move(1) : undefined,
  };
}

export type StudioViews = ReturnType<typeof useStudioViews>;
