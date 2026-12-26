import { expect, mock, test } from "bun:test";
import { cleanup, render, waitFor } from "@testing-library/react/pure";
import { ConvexProvider } from "convex/react";
import { JSDOM } from "jsdom";
import { createElement } from "react";
import { useChapterView } from "./use-chapter-view";

const publicationId = "chapter";

function TrackedImage() {
  return createElement("img", { ref: useChapterView(publicationId).trackView });
}

test("une planche chargée compte une seule vue quand elle est visible dans l’onglet actif", async () => {
  const dom = new JSDOM("<!doctype html>", { url: "https://trame.test" });
  const previous = {
    window: globalThis.window,
    document: globalThis.document,
    IntersectionObserver: globalThis.IntersectionObserver,
  };
  let visibility = "hidden";
  let notifyIntersection;
  Object.defineProperty(dom.window.document, "visibilityState", { get: () => visibility });
  Object.assign(globalThis, {
    window: dom.window,
    document: dom.window.document,
    IntersectionObserver: class {
      constructor(callback) {
        notifyIntersection = (ratio) => callback([{ isIntersecting: ratio > 0, intersectionRatio: ratio }]);
      }
      observe() {}
      disconnect() {}
    },
  });

  try {
    const mutation = mock(async () => null);
    const { container } = render(createElement(ConvexProvider, { client: { mutation } }, createElement(TrackedImage)));
    const image = container.querySelector("img");
    let loaded = false;
    Object.defineProperty(image, "complete", { get: () => loaded });
    Object.defineProperty(image, "naturalWidth", { get: () => loaded ? 600 : 0 });

    notifyIntersection(0.5);
    visibility = "visible";
    document.dispatchEvent(new dom.window.Event("visibilitychange"));
    expect(dom.window.localStorage.length).toBe(0);

    notifyIntersection(0);
    loaded = true;
    image.dispatchEvent(new dom.window.Event("load"));
    expect(dom.window.localStorage.length).toBe(0);

    visibility = "hidden";
    notifyIntersection(0.5);
    expect(dom.window.localStorage.length).toBe(0);

    visibility = "visible";
    document.dispatchEvent(new dom.window.Event("visibilitychange"));
    notifyIntersection(0.75);
    await waitFor(() => expect(mutation).toHaveBeenCalledTimes(1));
    expect(mutation.mock.calls[0][1]).toEqual({ publicationId, page: 0, visitorKey: expect.stringMatching(/^[0-9a-f]{64}$/) });
  } finally {
    cleanup();
    dom.window.close();
    Object.assign(globalThis, previous);
  }
});
