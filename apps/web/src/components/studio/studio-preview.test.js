import { expect, test } from "bun:test";
import { fireEvent, within } from "@testing-library/react/pure";
import { newPage } from "@/lib/comic/model";
import { currentDraftKey, writeDraft } from "@/lib/comic/storage";
import { mount, setupProjectTabs } from "./projects/project-tabs-test-utils";
import { openView } from "./views/view-test-utils";

setupProjectTabs();

test("l’aperçu lit le brouillon depuis la page active sans modifier la sélection ni la progression", async () => {
  const { ui, button } = await mount();
  fireEvent.click(button(/Interlude.*calque/));
  await openView(ui, "Aperçu");
  const preview = within(await ui.findByRole("dialog", { name: "Aperçu de L’orage" }));
  const reader = preview.getByRole("region", { name: "Lecteur de bande dessinée" });
  reader.getBoundingClientRect = () => ({ bottom: 800 });
  const sheets = preview.getByRole("region", { name: "Planches" });
  const pages = () => within(sheets).getAllByRole("img").map((image) => image.getAttribute("aria-label"));
  expect(pages()).toEqual(["Interlude"]);
  fireEvent.keyDown(sheets, { key: "ArrowLeft" });
  expect(pages()).toEqual(["Ouverture"]);
  fireEvent.click(button("Double page"));
  expect(pages()).toEqual(["Ouverture", "Interlude"]);
  fireEvent.click(button("Zoom avant"));
  expect(button("Réinitialiser le zoom").textContent).toBe("125 %");
  fireEvent.click(button("Défilement"));
  expect(pages()).toEqual(["Ouverture", "Interlude"]);
  expect(preview.queryByRole("link")).toBeNull();
  fireEvent.click(button("Plein écran"));
  fireEvent.keyDown(sheets, { key: "Escape" });
  expect(button("Plein écran")).toBeTruthy();
  fireEvent.click(button("Retour à l’atelier"));
  expect(ui.queryByRole("dialog")).toBeNull();
  expect(ui.getByRole("img", { name: "Planche Interlude" })).toBeTruthy();
  expect(Object.keys(window.localStorage).filter((key) => key.startsWith("trame:reading"))).toEqual([]);
});

test("l’aperçu webtoon respecte les espacements des séquences et propose de relire le chapitre", async () => {
  const page = newPage("Arrivée", { width: 1080, height: 1800 });
  await writeDraft(currentDraftKey, {
    draftKey: crypto.randomUUID(),
    comic: { title: "L’orage", webtoon: true, pages: [{ ...page, gapAfter: 360 }, newPage("Fin", page)] },
  });
  const { ui, button } = await mount();
  await openView(ui, "Aperçu");
  const preview = within(await ui.findByRole("dialog"));
  const chapter = preview.getByRole("region", { name: "Chapitre" });
  expect(preview.queryByRole("group", { name: "Mode de lecture" })).toBeNull();
  expect(preview.getByRole("progressbar", { name: "Progression dans le chapitre" })).toBeTruthy();
  expect(chapter.querySelector('[data-page="0"]').style.getPropertyValue("--ratio")).toBe("0.5");
  expect(within(chapter).getAllByRole("img")).toHaveLength(2);
  chapter.scrollTop = 500;
  fireEvent.click(button("Relire"));
  expect(chapter.scrollTop).toBe(0);
  fireEvent.keyDown(chapter, { key: "Escape" });
  expect(ui.queryByRole("dialog")).toBeNull();
});
