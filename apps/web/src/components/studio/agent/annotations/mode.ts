import { createContext, useEffectEvent, useLayoutEffect, useRef, useState } from "react";
import type { ComicPage } from "@/lib/comic/model";
import { pickStudioTarget, type StudioPick } from "@/lib/comic/agent/studio-annotations";

export const StudioAnnotationContext = createContext<ReturnType<typeof useStudioAnnotationMode> | null>(null);

export function useStudioAnnotationMode(page: ComicPage, pages: ComicPage[], openChat: () => void) {
  const header = useRef<HTMLElement>(null);
  const [panel, setPanel] = useState<Element | null>(null);
  const [pick, setPick] = useState<StudioPick>();

  function start() {
    const node = header.current;
    if (node) setPanel(node.closest("[data-slot=tabs-content]") ?? node.parentElement);
  }

  function finish() {
    setPick(undefined);
    setPanel(null);
    header.current?.querySelector<HTMLElement>("[data-annotation-toggle]")?.focus({ preventScroll: true });
  }
  const intercept = useEffectEvent((event: Event) => {
    const element = event.target;
    if (!(element instanceof Element) || element.closest("[data-annotation-toggle], [data-draft-images]")) return;
    if (event instanceof window.KeyboardEvent &&
      (event.key === "Tab" || event.key === "Escape" || event.ctrlKey || event.metaKey)) return;
    event.stopPropagation();
    if (event.type === "touchstart") return; // Let the browser scroll panes and long strips.
    event.preventDefault();
    if (event instanceof window.KeyboardEvent && (event.key === "Enter" || event.key === " ")) {
      setPick(pickStudioTarget(pages, page, element));
    } else if (event.type === "click" && event instanceof window.MouseEvent) {
      const point = event.detail || event.clientX || event.clientY ? { x: event.clientX, y: event.clientY } : undefined;
      setPick(pickStudioTarget(pages, page, element, point));
    }
  });
  const escape = useEffectEvent((event: KeyboardEvent) => {
    if (event.key !== "Escape" || event.defaultPrevented || event.isComposing ||
      (event.target instanceof Element && event.target.closest("[data-slot=popover-content], [data-slot=dialog-content]"))) return;
    event.preventDefault();
    if (pick) setPick(undefined);
    else finish();
  });

  useLayoutEffect(() => {
    if (!panel) return;
    const root = panel.closest("[data-studio]") ?? panel;
    root.setAttribute("data-annotating", "");
    const events = ["pointerdown", "pointerup", "mousedown", "touchstart", "click", "dblclick", "auxclick", "keydown", "dragover", "drop"];
    for (const name of events) root.addEventListener(name, intercept, true);
    window.addEventListener("keydown", escape);
    return () => {
      root.removeAttribute("data-annotating");
      for (const name of events) root.removeEventListener(name, intercept, true);
      window.removeEventListener("keydown", escape);
    };
  }, [panel]);

  return {
    header, active: !!panel, panel, page, pages, pick, setPick, start, finish,
    showChat: () => { finish(); openChat(); },
  };
}
