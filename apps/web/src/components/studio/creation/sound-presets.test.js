import { expect, test } from "bun:test";
import { fireEvent, within } from "@testing-library/react/pure";
import { newPage, newPanel } from "@/lib/comic/model";
import { currentDraftKey, writeDraft } from "@/lib/comic/storage";
import { studio } from "../bubbles/bubble-test-utils";
import { mount, setupProjectTabs } from "../projects/project-tabs-test-utils";

setupProjectTabs();

async function openGallery({ ui, button }, edit = false) {
  window.PointerEvent ??= window.MouseEvent;
  fireEvent.click(button(edit ? "Modifier l’onomatopée" : "Ajouter une onomatopée"));
  const dialog = within(await ui.findByRole("dialog", { name: "Onomatopées" }));
  const category = dialog.getByRole("combobox", { name: "Catégorie d’onomatopées" });
  async function browse(name) {
    fireEvent.click(category);
    const option = await ui.findByRole("option", { name });
    fireEvent.pointerDown(option);
    fireEvent.click(option);
    expect(category.textContent).toContain(name);
    expect(dialog.getAllByRole("button", { name: /^Style / })).toHaveLength(6);
  }
  return {
    category, browse, text: dialog.getByLabelText("Votre son"),
    keep: dialog.getByRole("checkbox", { name: "Garder mon texte" }),
    pick: name => fireEvent.click(dialog.getByRole("button", { name })),
  };
}

function typeSound(input, value) {
  input.focus();
  fireEvent.input(input, { target: { value } });
  fireEvent.keyUp(input, { key: "End" });
}

test("parcourir les exemples laisse le son intact et un clic applique le modèle à la page", async () => {
  const view = await studio();
  const { text, category, browse, pick, keep } = await openGallery(view);
  expect(category.textContent).toContain("BD");
  expect(text.value).toBe("BOUM !");
  await browse("Comics");
  expect(text.value).toBe("BOUM !");
  pick(/Style POW!/);
  expect(text.value).toBe("POW!");
  await browse("Manga");
  expect(text.value).toBe("POW!");
  pick(/Style ドン · Impact/);
  expect(text.value).toBe("ドン");
  expect(keep.getAttribute("aria-checked")).toBe("false");
  pick("Ajouter à la page");
  expect(view.painted()).toMatchObject([{ text: "ドン", name: "ドン", font: "zen-kaku-gothic-new" }]);

  const edit = await openGallery(view, true);
  expect(edit.category.textContent).toContain("Manga");
  expect(edit.keep.getAttribute("aria-checked")).toBe("true");
  edit.pick(/Style ゴゴゴ/);
  expect(edit.text.value).toBe("ドン");
  fireEvent.click(edit.keep);
  edit.pick(/Style シーン/);
  expect(edit.text.value).toBe("シーン");
  edit.pick("Annuler");
  expect(view.painted()[0].text).toBe("ドン");
});

test("un webtoon ouvre ses propres exemples et le texte saisi suit les changements de style", async () => {
  await writeDraft(currentDraftKey, {
    draftKey: crypto.randomUUID(),
    comic: { title: "L’orage", webtoon: true, pages: [newPage("Arrivée", { width: 1080, height: 1800 })] },
  });
  const view = await mount();
  const { category, text, keep, pick, browse } = await openGallery(view);
  expect(category.textContent).toContain("Webtoon");
  expect(text.value).toBe("Ba-dum");
  typeSound(text, "FZZZ !");
  expect(keep.getAttribute("aria-checked")).toBe("true");
  await browse("Science-fiction");
  pick(/Style PEW!/);
  expect(text.value).toBe("FZZZ !");
  expect(view.ui.getByLabelText("Couleur du son").value).toBe("#acfff6");
  typeSound(text, "");
  expect(keep.getAttribute("aria-checked")).toBe("false");
  pick(/Style BIP BIP/);
  expect(text.value).toBe("BIP BIP");
});

test("un style choisi dans une case conserve le texte et les réglages à la réouverture", async () => {
  const page = newPage("Ouverture");
  page.layers = [{ ...newPanel(page), name: "Fenêtre" }];
  await writeDraft(currentDraftKey, { draftKey: crypto.randomUUID(), comic: { title: "L’orage", pages: [page] } });
  const view = await studio();
  fireEvent.click(view.button("Fenêtre"));
  const { text, browse, pick } = await openGallery(view);
  typeSound(text, "Ka-tchac !");
  await browse("Fantasy");
  pick(/Style CLANG/);
  pick("Ajouter dans la case");
  const [group] = view.painted();
  expect(group.panel).toBe(true);
  const [, sound] = group.layers;
  expect(sound).toMatchObject({ text: "Ka-tchac !", font: "cinzel", textStroke: { width: 4 } });
  const edit = await openGallery(view, true);
  expect(edit.category.textContent).toContain("Fantasy");
  await edit.browse("Horreur");
  edit.pick(/Style GRRR/);
  edit.pick("Appliquer");
  expect(view.painted()[0].layers[1]).toMatchObject({
    id: sound.id, text: sound.text, font: "metal-mania", width: sound.width, height: sound.height,
  });
});
