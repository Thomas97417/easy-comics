import { OverlayScrollbars } from "overlayscrollbars";

export function attachSiteScrollbars(element: HTMLElement | null) {
  if (!element || !window.ResizeObserver) return;

  // Conserver le conteneur de défilement et les enfants gérés par React et Base UI.
  const page = element === document.body;
  const instance = OverlayScrollbars(page ? element : { target: element, elements: { viewport: element } }, {
    overflow: { x: page ? "scroll" : "hidden" },
    scrollbars: {
      theme: "site-scrollbar",
      clickScroll: "instant",
      autoHide: "scroll",
      autoHideDelay: 1200,
      autoHideSuspend: true,
    },
  });
  return () => instance.destroy();
}
