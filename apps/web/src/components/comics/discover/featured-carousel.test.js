import { expect, jest, test } from "bun:test";
import { act, cleanup, renderHook } from "@testing-library/react/pure";
import { JSDOM } from "jsdom";
import { useFeaturedCarousel } from "./use-featured-carousel";

test("la mise en avant repart après une navigation manuelle puis reprend son rythme habituel", () => {
  const dom = new JSDOM("<!doctype html><html><body></body></html>", { pretendToBeVisual: true });
  const previous = { window: globalThis.window, document: globalThis.document };
  Object.assign(globalThis, { window: dom.window, document: dom.window.document });
  const motion = Object.assign(new dom.window.EventTarget(), { matches: false });
  dom.window.matchMedia = () => motion;
  const items = [{ _id: "recent" }, { _id: "middle" }, { _id: "older" }];
  const advance = (ms) => act(() => jest.advanceTimersByTime(ms));

  jest.useFakeTimers();
  try {
    const { result, rerender } = renderHook(({ reading, slides = items }) => useFeaturedCarousel(slides, reading), {
      initialProps: { reading: false },
    });
    expect(result.current.index).toBe(0);
    advance(8_000);
    expect(result.current.index).toBe(1);

    advance(7_999);
    act(() => result.current.showSlide(2));
    advance(15_999);
    expect(result.current.index).toBe(2);
    advance(1);
    expect(result.current.index).toBe(0);
    advance(8_000);
    expect(result.current.index).toBe(1);

    rerender({ reading: true });
    advance(16_000);
    expect(result.current.index).toBe(1);
    rerender({ reading: false });
    advance(8_000);
    expect(result.current.index).toBe(2);

    act(() => {
      motion.matches = true;
      motion.dispatchEvent(new dom.window.Event("change"));
    });
    advance(16_000);
    expect(result.current.index).toBe(2);
    act(() => result.current.showSlide(0));
    advance(16_000);
    expect(result.current.index).toBe(0);
    act(() => {
      motion.matches = false;
      motion.dispatchEvent(new dom.window.Event("change"));
    });
    advance(16_000);
    expect(result.current.index).toBe(1);
    advance(8_000);
    expect(result.current.index).toBe(2);

    act(() => result.current.showSlide(2));
    rerender({ reading: false, slides: [{ _id: "series" }] });
    expect(result.current.selectedManually).toBe(false);
    rerender({ reading: false });
    expect(result.current.index).toBe(0);
  } finally {
    cleanup();
    jest.useRealTimers();
    dom.window.close();
    Object.assign(globalThis, previous);
  }
});
