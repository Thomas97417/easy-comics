import { expect, jest, test } from "bun:test";
import { act, render } from "@testing-library/react/pure";
import { createElement } from "react";
import { illustrationDurationMs, rememberIllustrationDurations } from "@/lib/comic/agent/illustration-progress";
import { setupProjectDom } from "../projects/project-tabs-test-utils";
import { IllustrationProgress } from "./illustration-progress";

setupProjectDom();

const model = "trame/seedream";
const completed = (durationMs, image = 1) => ({
  tool: "illustration", status: "done", model, image, startedAt: image * 100_000, durationMs,
});

test("la durée moyenne retient les cinq dernières illustrations réussies du même modèle", () => {
  const turns = [
    { _id: "a", operations: [completed(90_000), completed(10_000, 2), completed(20_000, 3)] },
    { _id: "b" },
    { _id: "c", operations: [
      completed(30_000, 4), completed(40_000, 5), completed(50_000, 6),
      { ...completed(80_000), model: "trame/sunburst" },
      { ...completed(70_000), status: "interrupted" },
      { ...completed(60_000), tool: "planArtwork" },
      completed(0), completed(undefined),
    ] },
  ];
  expect(illustrationDurationMs(turns, model)).toBe(30_000);
  expect(illustrationDurationMs(turns, "trame/nano-banana")).toBe(20_000);
});

test("les nouvelles conversations partagent les cinq derniers temps par compte et modèle, sans doublons", () => {
  const first = [{ _id: "a", operations: [completed(90_000), completed(10_000, 2), completed(20_000, 3)] }];
  const second = [{ _id: "b", operations: [
    completed(30_000, 4), completed(40_000, 5), completed(50_000, 6),
    { ...completed(70_000, 7), status: "interrupted" },
    { ...completed(80_000, 8), model: "trame/sunburst" },
  ] }];
  rememberIllustrationDurations(first, "alice");
  const key = window.localStorage.key(0);
  expect(illustrationDurationMs(second, model, "alice")).toBe(30_000);
  rememberIllustrationDurations(second, "alice");
  rememberIllustrationDurations(first, "alice");
  expect(illustrationDurationMs([], model, "alice")).toBe(30_000);
  expect(illustrationDurationMs(second, model, "alice")).toBe(30_000);
  expect(illustrationDurationMs([], "trame/sunburst", "alice")).toBe(80_000);
  expect(illustrationDurationMs([], model, "bob")).toBe(20_000);
  const samples = JSON.parse(window.localStorage.getItem(key));
  expect(samples.map(sample => sample.durationMs)).toEqual([50_000, 40_000, 30_000, 20_000, 10_000]);
});

test("un stockage illisible ou bloqué laisse fonctionner l’estimation de la conversation", () => {
  const turns = [{ _id: "a", operations: [completed(10_000)] }];
  rememberIllustrationDurations(turns, "alice");
  window.localStorage.setItem(window.localStorage.key(0), "{");
  expect(illustrationDurationMs([], model, "alice")).toBe(20_000);
  rememberIllustrationDurations(turns, "alice");
  expect(illustrationDurationMs([], model, "alice")).toBe(10_000);
  Object.defineProperty(window, "localStorage", { get() { throw new Error("Stockage bloqué"); } });
  rememberIllustrationDurations(turns, "alice");
  expect(illustrationDurationMs(turns, model, "alice")).toBe(10_000);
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
    const history = [{ _id: "a", operations: [completed(10_000)] }];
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
