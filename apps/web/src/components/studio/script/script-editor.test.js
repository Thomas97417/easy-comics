import { expect, test } from "bun:test";
import { fireEvent, waitFor, within } from "@testing-library/react/pure";
import { newPage, newText } from "@/lib/comic/model";
import { currentDraftKey, readDraft, writeDraft } from "@/lib/comic/storage";
import { mount, setupProjectTabs } from "../projects/project-tabs-test-utils";

setupProjectTabs();

async function openScript({ button, ui }) {
  fireEvent.click(button("Scénario et dialogues"));
  const dialog = within(await ui.findByRole("dialog", { name: "Scénario et dialogues" }));
  fireEvent.click(dialog.getByRole("tab", { name: "Pages et dialogues" }));
  return dialog;
}

function type(field, value) {
  field.focus();
  fireEvent.input(field, { target: { value } });
  fireEvent.keyUp(field, { key: "End" });
  fireEvent.blur(field);
}

test("écrire sur une autre page, chercher un personnage et retrouver sa bulle dans l’atelier", async () => {
  const studio = await mount();
  const script = await openScript(studio);
  type(script.getByLabelText("Scénario général"), "Deux sœurs cherchent un refuge.");
  type(script.getByLabelText("Indications de scène · Interlude"), "La pluie redouble.");
  fireEvent.click(script.getByRole("button", { name: "Ajouter une bulle · Interlude" }));
  type(script.getByLabelText(/Personnage · Dialogue/), "Éva");
  type(script.getByLabelText(/^Dialogue · Bulle/), "Où est la clé ?");
  fireEvent.click(script.getByRole("button", { name: "Annuler" }));
  expect(script.getByLabelText(/^Dialogue · Bulle/).value).toBe("");
  fireEvent.click(script.getByRole("button", { name: "Rétablir" }));
  type(script.getByRole("searchbox"), "eva");
  expect(script.queryByLabelText("Scénario général")).toBeNull();
  expect(script.getByLabelText(/^Dialogue · Bulle/).value).toBe("Où est la clé ?");
  fireEvent.click(script.getByRole("button", { name: /Localiser · Dialogue/ }));
  expect(studio.ui.getByRole("img", { name: "Planche Interlude" })).toBeTruthy();
  expect(studio.ui.getByLabelText("Contenu du texte").value).toBe("Où est la clé ?");
  await waitFor(async () => {
    const { comic } = await readDraft(currentDraftKey);
    expect(comic.scenario).toBe("Deux sœurs cherchent un refuge.");
    expect(comic.pages[0].layers).toEqual([]);
    expect(comic.pages[1]).toMatchObject({
      scene: "La pluie redouble.", layers: [{ kind: "bubble", speaker: "Éva", text: "Où est la clé ?" }],
    });
  });
});

test("une pause de saisie enregistre le scénario sans quitter le champ", async () => {
  const script = await openScript(await mount());
  const field = script.getByLabelText("Scénario général");
  field.focus();
  fireEvent.input(field, { target: { value: "À la tombée du jour." } });
  fireEvent.keyUp(field, { key: "End" });
  await waitFor(async () => expect((await readDraft(currentDraftKey)).comic.scenario).toBe("À la tombée du jour."), { timeout: 3000 });
  expect(document.activeElement === field).toBe(true);
  expect(field.value).toBe("À la tombée du jour.");
});

test("les textes des séquences verrouillées restent en lecture seule et Échap valide la dernière note", async () => {
  const page = newPage("Séquence 1", { width: 1080, height: 1900 });
  page.layers = [{ kind: "group", id: "g", name: "Case", locked: true, layers: [newText(page, "text")] }];
  await writeDraft(currentDraftKey, { draftKey: crypto.randomUUID(), comic: { title: "L’orage", pages: [page], webtoon: true } });
  const studio = await mount();
  const script = await openScript(studio);
  expect(script.getByLabelText(/^Texte ·/).disabled).toBe(true);
  const note = script.getByLabelText("Indications de scène · Séquence 1");
  note.focus();
  fireEvent.input(note, { target: { value: "Silence." } });
  fireEvent.keyUp(note, { key: "End" });
  fireEvent.keyDown(note, { key: "Escape" });
  await waitFor(async () => expect((await readDraft(currentDraftKey)).comic.pages[0].scene).toBe("Silence."));
});
