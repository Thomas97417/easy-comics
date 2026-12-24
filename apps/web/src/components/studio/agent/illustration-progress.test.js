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

test("une retouche seule indique la case sans afficher de compteur de lot", () => {
  const ui = render(createElement(IllustrationProgress, {
    image: 1, total: 1, target: "Page 1 · Case 3 · Retouche", model, turns: [], startedAt: Date.now(),
  }));
  expect(ui.getByText("Génération de l’image…")).toBeTruthy();
  expect(ui.getByText("Page 1 · Case 3 · Retouche")).toBeTruthy();
  expect(ui.getByRole("progressbar").textContent).toContain("%");
});

test("le pourcentage estimé ralentit, plafonne à 90 % et repart pour chaque image", () => {
  jest.useFakeTimers();
  try {
    const advance = (ms) => act(() => jest.advanceTimersByTime(ms));
    const startedAt = Date.now();
    const view = (image, start, turns = []) => createElement(IllustrationProgress, {
      image, total: 4, startedAt: start, model, turns,
    });
    const ui = render(view(1, startedAt));
    const progress = (image) => ui.getByRole("progressbar", { name: `Progression estimée de l’image ${image}` });
    const check = (image, value) => {
      const estimate = progress(image);
      expect(estimate.getAttribute("aria-valuenow")).toBe(String(value));
      expect(estimate.textContent).toBe(`${value} %`);
    };
    check(1, 0);
    advance(5000);
    check(1, 35);
    const history = [{ _id: "a", operations: [completed(10_000)] }];
    ui.rerender(view(1, startedAt, history));
    check(1, 35);
    advance(5000);
    check(1, 57);

    ui.rerender(view(2, undefined, history));
    expect(ui.getByRole("status").textContent).toContain("Génération de l’image 2 sur 4…");
    expect(ui.queryByRole("progressbar")).toBeNull();
    expect(jest.getTimerCount()).toBe(0);
    ui.rerender(view(2, Date.now() - 5000, history));
    check(2, 57);
    advance(180_000);
    check(2, 90);
    ui.rerender(view(2, Date.now() + 500, history));
    check(2, 0);
    advance(1500);
    check(2, 16);
    ui.unmount();
    expect(jest.getTimerCount()).toBe(0);
  } finally {
    jest.useRealTimers();
  }
});
