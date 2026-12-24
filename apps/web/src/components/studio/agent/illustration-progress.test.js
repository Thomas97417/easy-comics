import { expect, jest, test } from "bun:test";
import { act, render } from "@testing-library/react/pure";
import { createElement } from "react";
import { setupProjectDom } from "../projects/project-tabs-test-utils";
import { IllustrationProgress } from "./illustration-progress";

setupProjectDom();

test("une image seule indique la génération sans compteur de lot", () => {
  const ui = render(createElement(IllustrationProgress, { image: 1, total: 1 }));
  expect(ui.getByRole("status").textContent).toBe("Génération…");
  expect(ui.queryByRole("progressbar")).toBeNull();
});

test("le bandeau affiche le rang et le temps de l’image en cours sans pourcentage", () => {
  jest.useFakeTimers();
  try {
    const view = (image, startedAt) => createElement(IllustrationProgress, { image, total: 4, startedAt });
    const ui = render(view(3, Date.now() - 5000));
    const status = ui.getByRole("status", { name: "Génération en cours" });
    expect(status.textContent).toBe("Image 3 sur 4");
    expect(ui.getByText("5 s").parentElement).toBe(status.parentElement);
    expect(ui.container.textContent).not.toContain("%");
    expect(ui.queryByRole("progressbar")).toBeNull();

    ui.rerender(view(4));
    expect(status.textContent).toBe("Image 4 sur 4");
    expect(ui.queryByText("5 s")).toBeNull();
    expect(jest.getTimerCount()).toBe(0);
    ui.rerender(view(4, Date.now()));
    act(() => jest.advanceTimersByTime(1000));
    expect(ui.getByText("1 s")).toBeTruthy();
    ui.unmount();
    expect(jest.getTimerCount()).toBe(0);
  } finally {
    jest.useRealTimers();
  }
});
