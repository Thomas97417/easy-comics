import { useEffect, useState } from "react";
import { useResizeMeasurement } from "@/hooks/use-resize-measurement";

export type StudioView = "chat" | "canvas" | "script" | "preview";
type Layout = { main: StudioView; left?: StudioView };

const splitWidth = 720;
const measureWidth = (element: HTMLDivElement) => element.clientWidth;

export function useStudioViews(conversation?: string | null) {
  const [ref, width] = useResizeMeasurement(measureWidth, 0);
  const [layout, setLayout] = useState<Layout>({ main: conversation === undefined ? "canvas" : "chat" });
  const canSplit = width >= splitWidth;
  const { main } = layout;
  const left = canSplit ? layout.left : undefined;
  const showing = (view: StudioView) => main === view || left === view;
  const single = (view: StudioView) => setLayout({ main: view });

  // Les changements d’onglet remplacent la vue de droite. Un lien vers une vue déjà ouverte la conserve.
  function reveal(view: StudioView) {
    if (!showing(view)) setLayout({ left, main: view });
  }
  function pin(view: StudioView) {
    const other = main !== view ? main : left ?? (view === "canvas" ? "chat" : "canvas");
    setLayout({ left: view, main: other });
  }
  function inspectCanvas() {
    if (showing("canvas")) return;
    if (canSplit && showing("chat")) setLayout({ left: "chat", main: "canvas" });
    else reveal("canvas");
  }
  function close(view: StudioView) {
    if (left) single(view === left ? main : left);
    else single("canvas");
  }

  useEffect(() => {
    if (conversation !== undefined) {
      setLayout(current => {
        if (current.main === "chat") return current;
        if (current.left !== "chat") return { ...current, main: "chat" };
        return ref.current && measureWidth(ref.current) >= splitWidth ? current : { main: "chat" };
      });
    }
  }, [conversation, ref]);

  return { ref, width, left, main, showing, canSplit, single, reveal, pin, close, inspectCanvas };
}

export type StudioViews = ReturnType<typeof useStudioViews>;
