import { afterEach, expect, jest, test } from "bun:test";
import { RouterContextProvider } from "@tanstack/react-router";
import { act, fireEvent, render } from "@testing-library/react/pure";
import { ConvexProvider } from "convex/react";
import { getFunctionName } from "convex/server";
import { createElement } from "react";
import { setupProjectDom } from "@/components/studio/projects/project-tabs-test-utils";
import { catalogRouter, watchTagCounts, watchTagPage } from "../discover/discover-test-utils";
import { HeaderSearch } from "./header-search";

setupProjectDom();
const { NodeFilter, KeyboardEvent } = globalThis;
afterEach(() => {
  jest.useRealTimers();
  Object.assign(globalThis, { NodeFilter, KeyboardEvent });
});

function renderSearch(counts = {}, combinations = []) {
  Object.assign(globalThis, { NodeFilter: window.NodeFilter, KeyboardEvent: window.KeyboardEvent });
  const answers = new Map();
  const listeners = new Map();
  const subscriptions = [];
  const client = {
    watchQuery(query, { text }) {
      const name = getFunctionName(query);
      if (name === "comicSeries:tagCounts") return watchTagCounts(counts);
      if (name === "comicSeries:tagCombinations") {
        const watch = watchTagPage(combinations);
        return { ...watch, onUpdate(update) { subscriptions.push(name); return watch.onUpdate(update); } };
      }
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
    input, subscriptions,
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

test("ouvrir le champ propose les tags les plus utilisés et la saisie privilégie les préfixes et accepte les alias", () => {
  const ui = renderSearch({ "One-shot": 19, Shōnen: 2, Shōjo: 1, Action: 5, Sport: 4, Aventure: 3 });
  fireEvent.mouseDown(ui.input, { button: 0 });
  fireEvent.click(ui.input);
  expect(ui.getByText("Tags les plus utilisés")).toBeTruthy();
  const collections = ui.getByRole("link", { name: "Collections" });
  expect(collections.getAttribute("href")).toBe("/tags");
  expect(ui.getByRole("listbox").contains(collections)).toBe(false);
  expect(ui.getAllByRole("option").map(item => item.textContent)).toEqual([
    "One-shot19 séries", "Action5 séries", "Sport4 séries", "Aventure3 séries", "Shōnen2 séries",
  ]);
  ui.type("sho");
  expect(ui.queryByRole("link", { name: "Collections" })).toBeNull();
  expect(ui.getAllByRole("option").map(item => item.textContent)).toEqual(["Shōnen2 séries", "Shōjo1 série", "One-shot19 séries"]);
  ui.type("shounen");
  ui.debounce();
  ui.respond("shounen", []);
  const option = ui.getByRole("option");
  expect(option.textContent).toBe("Shōnen2 séries");
  expect(decodeURIComponent(option.getAttribute("href"))).toBe("/decouvrir?vue=series&tags=Shōnen#series");
  const clicks = [];
  option.addEventListener("click", event => { event.preventDefault(); clicks.push(option.href); });
  fireEvent.keyDown(ui.input, { key: "Enter" });
  expect(clicks).toHaveLength(1);
});

test("les tags utilisés complètent les titres et les créateurs sans suggérer de tag vide", () => {
  const ui = renderSearch({ Fantasy: 4 });
  ui.type("fan");
  ui.debounce();
  ui.respond("fan", {
    series: [{ _id: "1", title: "Fantômes" }], chapters: [{ _id: "2", title: "La fanfare" }],
    creators: [{ _id: "3", name: "Fanny" }],
  });
  expect(ui.getByText("Tags")).toBeTruthy();
  expect(ui.getByText("Fantasy")).toBeTruthy();
  expect(ui.queryByText("Fantastique")).toBeNull();
  expect(ui.getAllByRole("option")).toHaveLength(4);
  expect(ui.getAllByRole("option")[0].textContent).toBe("Fantômes");
});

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

test("ajouter deux tags garde le champ ouvert et prépare un seul lien de recherche", () => {
  const ui = renderSearch({ Action: 4, "Tranche de vie": 2, Aventure: 1 }, [
    { tags: ["Action", "Tranche de vie"], count: 1 }, { tags: ["Action"], count: 3 },
    { tags: ["Tranche de vie", "Aventure"], count: 1 },
  ]);
  ui.type("act");
  expect(ui.subscriptions).toHaveLength(0);
  fireEvent.click(ui.getByText("Action"));
  expect(ui.input.value).toBe("");
  expect(ui.getByRole("search").textContent).toBe("Action");
  expect(ui.queryByText("Ajouter un filtre")).toBeNull();
  expect(ui.getByText("Tags associés")).toBeTruthy();
  expect(ui.queryByRole("link", { name: "Collections" })).toBeNull();
  expect(ui.getByRole("option").textContent).toBe("Tranche de vie1 série");
  fireEvent.click(ui.getByText("Tranche de vie"));
  expect(ui.input.value).toBe("");
  expect(ui.getByRole("search").textContent).toBe("ActionTranche de vie");
  expect(ui.queryByRole("listbox")).toBeNull();
  const link = () => decodeURIComponent(ui.getByRole("link", { name: "Voir les séries" }).getAttribute("href"));
  expect(link().replaceAll("+", " ")).toContain("tags=Action,Tranche de vie");
  fireEvent.click(ui.getByRole("button", { name: "Retirer Action" }));
  expect(link().replaceAll("+", " ")).toContain("tags=Tranche de vie");
  expect(ui.subscriptions).toHaveLength(1);
  fireEvent.keyDown(ui.input, { key: "Backspace" });
  expect(ui.getByRole("search").textContent).toBe("");
  expect(ui.queryByRole("link", { name: "Voir les séries" })).toBeNull();
  expect(ui.getByText("Tags les plus utilisés")).toBeTruthy();
});

test("les flèches permettent de compléter la sélection au clavier avant de valider", () => {
  const ui = renderSearch({ Action: 2, Aventure: 1 }, [{ tags: ["Action", "Aventure", "Enquête"], count: 1 }]);
  ui.type("act");
  ui.debounce();
  ui.respond("act", []);
  fireEvent.keyDown(ui.input, { key: "Enter" });
  expect(ui.getByRole("button", { name: "Retirer Action" })).toBeTruthy();
  expect(ui.input.getAttribute("aria-activedescendant")).toBeNull();
  fireEvent.keyDown(ui.input, { key: "ArrowDown" });
  fireEvent.keyDown(ui.input, { key: "Enter" });
  expect(ui.getByRole("button", { name: "Retirer Aventure" })).toBeTruthy();
  expect(ui.input.getAttribute("aria-activedescendant")).toBeNull();
  expect(ui.getByRole("link", { name: "Voir les séries" }).getAttribute("href")).toContain("tags=Action%2CAventure");
});

test("les commandes au clavier complètent les pastilles et conservent leurs validations", () => {
  const ui = renderSearch({ Action: 4 });
  const link = () => decodeURIComponent(ui.getByRole("link", { name: "Voir les séries" }).getAttribute("href"));
  ui.type("tag:action chapitres:>=50");
  expect(link()).toContain("minChapitres=50");
  ui.type("tag:action chapitres:>=50 ");
  expect(ui.input.value).toBe("");
  expect(ui.getByRole("button", { name: "Retirer ≥ 50 chapitres" })).toBeTruthy();
  ui.type("chapitres:<5");
  expect(ui.getByRole("alert")).toBeTruthy();
  expect(ui.queryByRole("link", { name: "Voir les séries" })).toBeNull();
  ui.type('-tag:"Tranche de vie" statut:"En pause" ');
  expect(ui.getByRole("button", { name: "Retirer Sans Tranche de vie" })).toBeTruthy();
  expect(link().replaceAll("+", " ")).toContain("tags=Action,-Tranche de vie");
  expect(link().replaceAll("+", " ")).toContain("statut=En pause");
  expect(link()).toContain("minChapitres=50");
});

test("après un tag, la saisie libre retrouve les séries, chapitres et créateurs et conserve la sélection", () => {
  const ui = renderSearch({ Action: 5, Fantasy: 4 }, [{ tags: ["Action", "Fantasy"], count: 2 }]);
  ui.type("act");
  fireEvent.click(ui.getByText("Action"));
  ui.type("fan");
  ui.debounce();
  ui.respond("fan", {
    series: [{ _id: "1", title: "Fantômes" }], chapters: [{ _id: "2", title: "La fanfare" }],
    creators: [{ _id: "3", name: "Fanny" }],
  });
  expect(ui.getAllByRole("option").map(el => el.getAttribute("href"))).toEqual([
    "/series/1", "/decouvrir?vue=series&tags=Action%2CFantasy#series", "/publications/2", "/createurs/3",
  ]);
  expect(ui.getByText("2 séries")).toBeTruthy();
  expect(ui.queryByRole("link", { name: "Voir les séries" })).toBeNull();
  fireEvent.click(ui.getByLabelText("Effacer la recherche"));
  expect(ui.getByRole("button", { name: "Retirer Action" })).toBeTruthy();
  expect(ui.getByText("Tags associés")).toBeTruthy();
});

test("Entrée soumet la combinaison sans ajouter le tag suggéré sous le pointeur", () => {
  const ui = renderSearch({ Action: 2, Aventure: 1 });
  ui.type("tag:Action pages:>=5");
  const link = ui.getByRole("link", { name: "Voir les séries" });
  const clicks = [];
  link.addEventListener("click", event => { event.preventDefault(); clicks.push(link.href); });
  fireEvent.mouseMove(ui.getByRole("option"));
  fireEvent.keyDown(ui.input, { key: "Enter" });
  expect(clicks).toHaveLength(1);
  expect(clicks[0]).toContain("minPages=5");
  expect(clicks[0]).not.toContain("Aventure");
});
