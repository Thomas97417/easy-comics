import { expect, spyOn, test } from "bun:test";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, waitFor, within } from "@testing-library/react/pure";
import { ConvexProvider } from "convex/react";
import { createElement } from "react";
import { mockClient, project, setupProjectDom } from "@/components/studio/projects/project-tabs-test-utils";
import { newPage } from "@/lib/comic/model";

setupProjectDom();

async function compare(images, pages, { webtoon, draft, sourceRevision } = {}) {
  const { VersionPreview } = await import("./version-preview");
  const cloud = await import("@/lib/comic/cloud");
  const load = spyOn(cloud, "loadComicDraft").mockResolvedValue({ title: project.title, pages, webtoon });
  const client = mockClient(project, { queries: {
    "comics/versions:images": { onUpdate: () => () => {}, localQueryResult: () => images },
  } });
  const version = { id: "archive", number: images ? 1 : undefined, title: "Avant", pageCount: images?.length ?? pages.length, sourceRevision };
  const ui = render(createElement(ConvexProvider, { client },
    createElement(QueryClientProvider, { client: new QueryClient() },
      createElement(VersionPreview, {
        project: { ...project, webtoon, pageCount: pages.length }, version, draft, onClose: () => {},
      }))));
  const click = name => fireEvent.click(ui.getByRole("button", { name }));
  return { ui, click, load };
}

test("la comparaison ouvre les deux planches et conserve la page et le zoom en vue individuelle", async () => {
  const { ui, click, load } = await compare(["/1.jpg", "/2.jpg", "/3.jpg"], [
    newPage("Début"), newPage("Milieu"), newPage("Fin"),
  ]);
  await ui.findByRole("img", { name: "Aperçu · Début" });
  expect(ui.getAllByRole("img")).toHaveLength(2);
  expect(ui.getByRole("button", { name: "Côte à côte", pressed: true })).toBeTruthy();
  click("Page suivante");
  click("Zoom avant");
  expect(ui.getByRole("img", { name: "Avant, page 2" }).getAttribute("src")).toBe("/2.jpg");
  expect(ui.getByRole("img", { name: "Aperçu · Milieu" })).toBeTruthy();
  const scales = () => [...document.querySelectorAll(".reader-sheets")].map(sheet => sheet.style.getPropertyValue("--scale"));
  expect(scales()).toEqual(["1.25", "1.25"]);
  click("Brouillon actuel");
  expect(ui.getAllByRole("img")).toHaveLength(1);
  expect(ui.getByText("Page 2 sur 3")).toBeTruthy();
  click("Page suivante");
  click("Version 1");
  expect(ui.getByRole("img").getAttribute("src")).toBe("/3.jpg");
  expect(ui.getByRole("button", { name: "Page suivante" }).disabled).toBe(true);
  click("Côte à côte");
  expect(scales()).toEqual(["1.25", "1.25"]);
  expect(ui.getByRole("img", { name: "Aperçu · Fin" })).toBeTruthy();
  click("Réinitialiser le zoom");
  expect(scales()).toEqual(["1", "1"]);
  click("Zoom arrière");
  expect(scales()).toEqual(["0.75", "0.75"]);
  expect(load).toHaveBeenCalledTimes(1);
});

test("les raccourcis du comparateur respectent les limites du zoom et celui du navigateur", async () => {
  const { ui } = await compare(["/1.jpg"], [newPage("Début")]);
  await ui.findByRole("img", { name: "Aperçu · Début" });
  const dialog = ui.getByRole("dialog");
  const key = (key, options = {}) => fireEvent.keyDown(dialog, { key, ...options });
  key("+", { ctrlKey: true });
  expect(ui.getByText("100 %")).toBeTruthy();
  for (let i = 0; i < 10; i++) key("+");
  expect(ui.getByText("300 %")).toBeTruthy();
  expect(ui.getByRole("button", { name: "Zoom avant" }).disabled).toBe(true);
  key("0");
  for (let i = 0; i < 3; i++) key("-");
  expect(ui.getByText("50 %")).toBeTruthy();
  expect(ui.getByRole("button", { name: "Zoom arrière" }).disabled).toBe(true);
});

test("une page ajoutée ou supprimée ne se retrouve pas face à une autre page", async () => {
  const { ui, click } = await compare(["/1.jpg"], [newPage("Début"), newPage("Fin")]);
  await ui.findByRole("img", { name: "Aperçu · Début" });
  click("Page suivante");
  expect(ui.getByText("Page 2 absente de cette version.")).toBeTruthy();
  expect(ui.getByRole("img", { name: "Aperçu · Fin" })).toBeTruthy();
  expect(ui.getByText("Page 2 sur 2")).toBeTruthy();
  click("Page précédente");
  expect(ui.getAllByRole("img")).toHaveLength(2);
});

test("une image manquante conserve sa place dans la pagination", async () => {
  const { ui, click } = await compare([null, "/2.jpg"], [newPage("Début")]);
  await ui.findByRole("img", { name: "Aperçu · Début" });
  expect(ui.getByText("Page 1 indisponible.")).toBeTruthy();
  click("Page suivante");
  expect(ui.getByRole("img").getAttribute("src")).toBe("/2.jpg");
  fireEvent.error(ui.getByRole("img"));
  expect(ui.getByText("Page 2 indisponible.")).toBeTruthy();
  click("Page précédente");
  expect(ui.getByText("Page 1 sur 2")).toBeTruthy();
});

test("comparer deux titres d’une même archive ne charge les pages qu’une fois", async () => {
  const backup = spyOn(await import("@/lib/comic/versions"), "versionSource");
  const { ui, load } = await compare(null, [newPage("Commune")], { sourceRevision: project.revision });
  expect(await ui.findAllByRole("img", { name: "Aperçu · Commune" })).toHaveLength(2);
  expect(load).toHaveBeenCalledTimes(1);
  expect(backup).not.toHaveBeenCalled();
});

test("l’atelier compare une sauvegarde au brouillon en cours sans le recharger", async () => {
  const versions = await import("@/lib/comic/versions");
  const pages = [newPage("Première"), newPage("Ancienne")];
  const backup = spyOn(versions, "versionSource").mockResolvedValue({ title: "Avant", pages });
  const draft = { title: "Après", pages: [pages[0], newPage("Modifiée")] };
  const { ui, click, load } = await compare(null, pages, { draft });
  await within(ui.getByRole("region", { name: "Sauvegarde" })).findByRole("img", { name: "Aperçu · Première" });
  click("Page suivante");
  expect(ui.getByRole("img", { name: "Aperçu · Modifiée" })).toBeTruthy();
  expect(ui.getByRole("img", { name: "Aperçu · Ancienne" })).toBeTruthy();
  expect(load).not.toHaveBeenCalled();
  expect(backup).toHaveBeenCalledTimes(1);
});

test("les découpes publiées d’un webtoon défilent dans le même aperçu mobile que le brouillon", async () => {
  const { ui, click } = await compare(["/a.jpg", "/b.jpg"], [newPage("Séquence")], { webtoon: true });
  const published = ui.getByRole("region", { name: "Version 1" });
  const draft = ui.getByRole("region", { name: "Brouillon actuel" });
  await waitFor(() => expect(draft.querySelector("canvas")).toBeTruthy());
  expect(published.querySelectorAll("img")).toHaveLength(2);
  expect(ui.queryByRole("button", { name: "Page suivante" })).toBeNull();
  const [left, right] = document.querySelectorAll("[data-sequence-viewport]");
  for (const view of [left, right]) {
    Object.defineProperty(view.firstElementChild, "clientWidth", { value: 300 });
    Object.defineProperty(view, "scrollWidth", { value: 300 });
  }
  fireEvent.scroll(left, { target: { scrollTop: 250 } });
  expect(right.scrollTop).toBe(250);
  fireEvent.scroll(right, { target: { scrollTop: 120 } });
  expect(left.scrollTop).toBe(120);
  click("Zoom avant");
  expect(ui.getByText("125 %")).toBeTruthy();
});
