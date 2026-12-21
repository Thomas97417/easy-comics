import { afterEach, expect, jest, test } from "bun:test";
import { RouterContextProvider } from "@tanstack/react-router";
import { act, fireEvent, render } from "@testing-library/react/pure";
import { ConvexProvider } from "convex/react";
import { createElement } from "react";
import { setupProjectDom } from "@/components/studio/projects/project-tabs-test-utils";
import { catalogRouter } from "../discover/discover-test-utils";
import { HeaderSearch } from "./header-search";

setupProjectDom();
const { NodeFilter, KeyboardEvent } = globalThis;
afterEach(() => {
  jest.useRealTimers();
  Object.assign(globalThis, { NodeFilter, KeyboardEvent });
});

function renderSearch() {
  Object.assign(globalThis, { NodeFilter: window.NodeFilter, KeyboardEvent: window.KeyboardEvent });
  const answers = new Map();
  const listeners = new Map();
  const client = {
    watchQuery(_, { text }) {
      return {
        localQueryResult() {
          const answer = answers.get(text);
          if (answer instanceof Error) throw answer;
          return answer;
        },
        onUpdate(update) {
          listeners.set(text, update);
          return () => listeners.delete(text);
        },
      };
    },
  };
  const ui = render(createElement(RouterContextProvider, { router: catalogRouter() },
    createElement(ConvexProvider, { client }, createElement(HeaderSearch))));
  const input = ui.getByRole("combobox");
  input.focus();
  jest.useFakeTimers();
  return {
    ...ui,
    input,
    type(value) {
      fireEvent.input(input, { target: { value } });
      fireEvent.keyUp(input, { key: value.at(-1) });
    },
    debounce: () => act(() => jest.advanceTimersByTime(200)),
    respond(text, answer) {
      answers.set(text, Array.isArray(answer) ? {
        series: [], chapters: [], creators: answer.map(name => ({ _id: name, name })),
      } : answer);
      act(() => listeners.get(text)?.());
    },
  };
}

test("les suggestions restent visibles pendant la saisie et jusqu’à la réponse de Convex", () => {
  const ui = renderSearch();
  ui.type("th");
  expect(ui.getByRole("status").textContent).toContain("Recherche en cours");
  ui.debounce();
  ui.respond("th", ["Thomas", "Théo"]);
  const thomas = ui.getByText("Thomas");
  const list = ui.getByRole("listbox");
  ui.type("tho");
  expect(ui.getByText("Thomas")).toBe(thomas);
  expect(ui.queryByText("Théo")).toBeNull();
  ui.type("thom");
  expect(ui.getByText("Thomas")).toBe(thomas);
  expect(ui.queryByText(/Recherche en cours/)).toBeNull();
  expect(list.getAttribute("aria-busy")).toBe("true");
  ui.debounce();
  expect(ui.getByText("Thomas")).toBe(thomas);
  expect(ui.queryByText("Théo")).toBeNull();
  ui.type("thomas");
  ui.respond("thom", ["Thompson"]);
  expect(ui.getByText("Thomas")).toBe(thomas);
  ui.debounce();
  ui.respond("thomas", ["Thomas"]);
  expect(list.getAttribute("aria-busy")).toBe("false");
  expect(ui.getByText("Thomas")).toBe(thomas);
  expect(ui.queryByText("Théo")).toBeNull();
});

function searchWithResults() {
  const ui = renderSearch();
  ui.type("th");
  ui.debounce();
  ui.respond("th", ["Théo", "Thomas"]);
  return ui;
}

test("corriger la saisie fait réapparaître les suggestions qui correspondent à nouveau", () => {
  const ui = searchWithResults();
  ui.type("tho");
  ui.debounce();
  ui.type("th");
  expect(ui.getByText("Théo")).toBeTruthy();
  expect(ui.getByText("Thomas")).toBeTruthy();
  ui.type("thx");
  expect(ui.queryByText("Créateurs")).toBeNull();
  expect(ui.getByRole("status").textContent).toContain("Recherche en cours");
  ui.type("THE");
  expect(ui.getByText("Théo")).toBeTruthy();
  expect(ui.queryByText("Thomas")).toBeNull();
  ui.debounce();
  ui.respond("THE", ["Théo", "Théodore"]);
  expect(ui.getByText("Théodore")).toBeTruthy();
});

test("chaque mot filtre les titres et les noms sans tenir compte des détails", () => {
  const ui = renderSearch();
  ui.type("le");
  ui.debounce();
  ui.respond("le", {
    series: [{ _id: "1", title: "Le cœur bleu" }],
    chapters: [{ _id: "2", title: "Le voyage", series: "Le cœur bleu" }],
    creators: [{ _id: "3", name: "Léa Cœur" }],
  });
  ui.type("le coe");
  expect(ui.getByText("Le cœur bleu")).toBeTruthy();
  expect(ui.getByText("Léa Cœur")).toBeTruthy();
  expect(ui.queryByText("Chapitres")).toBeNull();
});

test("Entrée ne valide pas le premier résultat de la recherche précédente", () => {
  const ui = searchWithResults();
  const clicks = [];
  ui.getByRole("listbox").addEventListener("click", event => {
    event.preventDefault();
    event.stopPropagation();
    clicks.push(event.target.getAttribute("href"));
  }, true);
  ui.type("thom");
  fireEvent.keyDown(ui.input, { key: "Enter" });
  expect(clicks).toEqual([]);
  ui.debounce();
  ui.respond("thom", ["Thomas"]);
  fireEvent.keyDown(ui.input, { key: "Enter" });
  expect(clicks).toEqual(["/createurs/Thomas"]);
});

test("effacer le champ empêche les anciennes suggestions de réapparaître", () => {
  const ui = searchWithResults();
  fireEvent.click(ui.getByLabelText("Effacer la recherche"));
  expect(ui.queryByRole("listbox")).toBeNull();
  ui.type("tho");
  expect(ui.queryByText("Thomas")).toBeNull();
  expect(ui.getByRole("status").textContent).toContain("Recherche en cours");
});

for (const [response, message] of [[[], "Aucun résultat"], [new Error(), "Recherche indisponible"]]) {
  test(`« ${message} » remplace les suggestions dès la réponse`, () => {
    const ui = searchWithResults();
    ui.type("thx");
    ui.debounce();
    ui.respond("thx", response);
    expect(ui.getByRole("status").textContent).toContain(message);
    expect(ui.queryByText("Thomas")).toBeNull();
    ui.type("tho");
    expect(ui.queryByText("Thomas")).toBeNull();
  });
}
