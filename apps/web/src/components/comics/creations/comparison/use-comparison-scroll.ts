import { useCallback, useRef } from "react";

// Chaque panneau peut piloter le défilement. Les images publiées prennent parfois
// leurs dimensions après l’ouverture, lorsque le brouillon est déjà visible.
export function useComparisonScroll(webtoon: boolean) {
  const position = useRef({ x: 0.5, y: webtoon ? 0 : 0.5 });
  const panels = useRef(new Set<() => void>());

  return useCallback((view: HTMLDivElement | null) => {
    const sheet = view?.firstElementChild;
    if (!view || !sheet) return;
    let left = 0;
    let top = 0;

    const align = () => {
      const { x, y } = position.current;
      view.scrollLeft = x * view.scrollWidth - view.clientWidth / 2;
      view.scrollTop = webtoon ? y * sheet.clientWidth : y * view.scrollHeight - view.clientHeight / 2;
      left = view.scrollLeft;
      top = view.scrollTop;
    };

    const onScroll = () => {
      // Ne pas renvoyer le défilement programmatique vers le panneau d’origine.
      if (view.scrollLeft === left && view.scrollTop === top) return;
      left = view.scrollLeft;
      top = view.scrollTop;
      if (!view.scrollWidth || !(webtoon ? sheet.clientWidth : view.scrollHeight)) return;
      position.current = {
        x: (left + view.clientWidth / 2) / view.scrollWidth,
        // Une bande de webtoon peut avoir été allongée entre les deux versions.
        y: webtoon ? top / sheet.clientWidth : (top + view.clientHeight / 2) / view.scrollHeight,
      };
      for (const update of panels.current) if (update !== align) update();
    };

    panels.current.add(align);
    const observer = new ResizeObserver(align);
    observer.observe(view);
    observer.observe(sheet);
    view.addEventListener("scroll", onScroll, { passive: true });
    align();
    return () => {
      panels.current.delete(align);
      observer.disconnect();
      view.removeEventListener("scroll", onScroll);
    };
  }, [webtoon]);
}
