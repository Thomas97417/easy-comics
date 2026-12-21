import { expect, jest, test } from "bun:test";
import { act, render } from "@testing-library/react/pure";
import { createElement } from "react";
import { illustrationDurationMs } from "@/lib/comic/agent/illustration-progress";
import { setupProjectDom } from "../projects/project-tabs-test-utils";
import { IllustrationProgress } from "./illustration-progress";

setupProjectDom();

const model = "trame/seedream";
const completed = (durationMs) => ({ tool: "illustration", status: "done", model, durationMs });

test("la durée moyenne retient les cinq dernières illustrations réussies du même modèle", () => {
  const turns = [
    { operations: [completed(90_000), completed(10_000), completed(20_000)] },
    {},
    { operations: [
      completed(30_000), completed(40_000), completed(50_000),
      { ...completed(80_000), model: "trame/sunburst" },
      { ...completed(70_000), status: "interrupted" },
      { ...completed(60_000), tool: "planArtwork" },
      completed(0), completed(undefined),
    ] },
  ];
  expect(illustrationDurationMs(turns, model)).toBe(30_000);
  expect(illustrationDurationMs(turns, "trame/nano-banana")).toBe(20_000);
});

test("l’estimation ralentit, reste dans la case en cours et repart au changement d’image", () => {
  jest.useFakeTimers();
  try {
    const advance = (ms) => act(() => jest.advanceTimersByTime(ms));
    const startedAt = Date.now();
    const view = (done, start, turns = []) => createElement(IllustrationProgress, {
      done, total: 4, startedAt: start, model, turns,
    });
    const ui = render(view(0, startedAt));
    const bar = ui.getByRole("progressbar", { name: "Progression des illustrations" });
    const width = () => parseFloat(bar.nextElementSibling.style.width);
    expect(width()).toBe(0);
    advance(5000);
    const first = width();
    expect(first).toBeGreaterThan(0);
    const history = [{ operations: [completed(10_000)] }];
    ui.rerender(view(0, startedAt, history));
    expect(width()).toBe(first);
    advance(5000);
    expect(width()).toBeGreaterThan(first);
    expect(width() - first).toBeLessThan(first);
    expect(bar.value).toBe(0);

    ui.rerender(view(1, undefined, history));
    expect(bar.value).toBe(1);
    expect(bar.nextElementSibling).toBeNull();
    ui.rerender(view(1, Date.now() - 5000, history));
    expect(bar.nextElementSibling.style.left).toBe("25%");
    expect(width()).toBeGreaterThan(first);
    advance(180_000);
    expect(width()).toBeCloseTo(22.5);
    expect(width()).toBeLessThanOrEqual(22.5);
    expect(bar.value).toBe(1);
    ui.rerender(view(1, Date.now() + 500, history));
    expect(width()).toBe(0);
    advance(1500);
    expect(width()).toBeGreaterThan(0);
    ui.unmount();
    expect(jest.getTimerCount()).toBe(0);
  } finally {
    jest.useRealTimers();
  }
});
