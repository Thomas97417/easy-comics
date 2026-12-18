import { useLayoutEffect, useRef } from "react";
import { annotationKey, type Annotation } from "@my-better-t-app/backend/agent/annotations";
import type { StudioAnchor, StudioPick } from "@/lib/comic/agent/studio-annotations";
import type { ComicPage } from "@/lib/comic/model";
import { AnnotationBadge } from "./editor";

type Props = {
  root: Element;
  pages: ComicPage[];
  notes: Annotation[];
  anchors: Map<string, StudioAnchor>;
  select: (pick: StudioPick) => void;
};

export function StudioPins({ root, pages, notes, anchors, select }: Props) {
  const pins = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const buttons = pins.current?.querySelectorAll("button");
    if (!buttons) return;
    // A page may have been remounted, zoomed or resized since the note was written.
    const boards = new Map(Array.from(root.querySelectorAll<HTMLElement>("[data-annotation-page]"),
      (node) => [node.dataset.annotationPage, node]));
    for (const note of notes) {
      const point = note.studio?.point;
      const element = boards.get(note.pageId);
      const page = pages.find((item) => item.id === note.pageId);
      if (point && element && page) {
        anchors.set(annotationKey(note), { element, x: point.x / page.width, y: point.y / page.height });
      }
    }

    function position() {
      buttons?.forEach((button) => {
        const anchor = anchors.get(button.dataset.key!);
        if (!anchor?.element.isConnected) {
          button.hidden = true;
          return;
        }
        const box = anchor.element.getBoundingClientRect();
        const x = box.left + box.width * anchor.x;
        const y = box.top + box.height * anchor.y;
        const clip = anchor.element.closest(".studio-scroll-area")?.getBoundingClientRect();
        button.hidden = !box.width || !box.height || !!clip && (x < clip.left || x > clip.right || y < clip.top || y > clip.bottom);
        if (button.hidden) return;
        button.style.left = x + "px";
        button.style.top = y + "px";
      });
    }
    const observer = new ResizeObserver(position);
    for (const { element } of anchors.values()) observer.observe(element);
    position();
    root.addEventListener("scroll", position, true);
    window.addEventListener("resize", position);
    return () => {
      observer.disconnect();
      root.removeEventListener("scroll", position, true);
      window.removeEventListener("resize", position);
    };
  }, [root, pages, notes, anchors]);

  return (
    <div ref={pins}>
      {notes.map((target, index) => {
        if (!target.studio) return null;
        const key = annotationKey(target);
        return (
          <button type="button" key={key} data-key={key} title={target.text}
            aria-label={`Annotation ${index + 1} · ${target.label}`}
            className="fixed z-35 -translate-x-1/2 -translate-y-1/2 cursor-pointer rounded-full shadow-md ring-2 ring-white hover:scale-110"
            onClick={() => {
              const anchor = anchors.get(key);
              if (anchor) select({ target, anchor });
            }}>
            <AnnotationBadge number={index + 1} />
          </button>
        );
      })}
    </div>
  );
}
