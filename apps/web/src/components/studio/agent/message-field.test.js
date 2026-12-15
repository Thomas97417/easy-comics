import { expect, test } from "bun:test";
import { cleanup, render } from "@testing-library/react/pure";
import { JSDOM } from "jsdom";
import { createElement, createRef } from "react";
import { MessageField } from "./message-field";

test("sans field-sizing, la saisie grandit, se réadapte à la largeur et revient sur une ligne", () => {
  const { window } = new JSDOM("<!doctype html><html><body></body></html>");
  const previous = { window: globalThis.window, document: globalThis.document, ResizeObserver: globalThis.ResizeObserver };
  let resize;
  Object.assign(globalThis, {
    window, document: window.document,
    ResizeObserver: class {
      constructor(callback) { resize = callback; }
      observe() {}
      disconnect() {}
    },
  });
  try {
    const ref = createRef();
    const field = (text) => createElement(MessageField, { ref, text, canSend: true, onChange: () => {} });
    const { rerender } = render(field(""));
    const input = ref.current;
    expect(input.rows).toBe(1);
    // JSDOM doesn't lay out text. Simulate the browser's measurements, including a wrapped line.
    let width = 300;
    let height = 60;
    Object.defineProperties(input, {
      clientWidth: { get: () => width },
      scrollHeight: { get: () => height },
    });
    rerender(field("Première ligne\nDeuxième ligne"));
    expect(input.style.height).toBe("60px");
    width = 210;
    height = 80;
    resize();
    expect(input.style.height).toBe("80px");
    height = 40;
    rerender(field(""));
    expect(input.style.height).toBe("40px");
  } finally {
    cleanup();
    window.close();
    Object.assign(globalThis, previous);
  }
});
