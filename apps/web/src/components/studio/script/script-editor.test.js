import { expect, test } from "bun:test";
import { fireEvent, waitFor, within } from "@testing-library/react/pure";
import { newPage, newText } from "@/lib/comic/model";
import { currentDraftKey, readDraft, writeDraft } from "@/lib/comic/storage";
import { mount, setupProjectTabs } from "../projects/project-tabs-test-utils";
import { openView } from "../views/view-test-utils";

setupProjectTabs();

async function openScript({ ui }) {
  await openView(ui, "Trame");
  const dialog = within(await ui.findByRole("dialog", { name: "Trame" }));
  fireEvent.click(dialog.getByRole("tab", { name: "Pages et dialogues" }));
  const reminder = dialog.getByRole("button", { name: "Scénario du chapitre", expanded: false });
  fireEvent.click(reminder);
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
  type(script.getByLabelText("Scénario du chapitre"), "Deux sœurs cherchent un refuge.");
  type(script.getByLabelText("Indications de scène · Interlude"), "La pluie redouble.");
  fireEvent.click(script.getByRole("button", { name: "Ajouter une bulle · Interlude" }));
  type(script.getByLabelText(/Personnage · Dialogue/), "Éva");
  type(script.getByLabelText(/^Dialogue · Bulle/), "Où est la clé ?");
  fireEvent.click(script.getByRole("button", { name: "Annuler" }));
  expect(script.getByLabelText(/^Dialogue · Bulle/).value).toBe("");
  fireEvent.click(script.getByRole("button", { name: "Rétablir" }));
  type(script.getByRole("searchbox"), "eva");
  expect(script.queryByLabelText("Scénario du chapitre")).toBeNull();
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
  const field = script.getByLabelText("Scénario du chapitre");
  field.focus();
  fireEvent.input(field, { target: { value: "À la tombée du jour." } });
  fireEvent.keyUp(field, { key: "End" });
  await waitFor(async () => expect((await readDraft(currentDraftKey)).comic.scenario).toBe("À la tombée du jour."), { timeout: 3000 });
  expect(document.activeElement === field).toBe(true);
  expect(field.value).toBe("À la tombée du jour.");
});

test("le scénario replié ouvre le même texte dans Chapitre et la recherche le déplie", async () => {
  const script = await openScript(await mount());
  const tab = name => fireEvent.click(script.getByRole("tab", { name }));
  type(script.getByLabelText("Scénario du chapitre"), "Un train en retard.");
  fireEvent.click(script.getByRole("button", { name: "Ouvrir dans Chapitre" }));
  expect(script.getByRole("textbox", { name: "Scénario du chapitre" }).value).toBe("Un train en retard.");
  type(script.getByLabelText("Scénario du chapitre"), "Un train en avance.");
  expect(script.getByRole("button", { name: "Reprendre le scénario" })).toBeTruthy();
  tab("Pages et dialogues");
  expect(script.queryByRole("textbox", { name: "Scénario du chapitre" })).toBeNull();
  type(script.getByRole("searchbox"), "train");
  expect(script.getByRole("textbox", { name: "Scénario du chapitre" }).value).toBe("Un train en avance.");
});

test("revenir d’un autre onglet retrouve la carte choisie, son contenu et son panneau replié", async () => {
  const script = await openScript(await mount());
  const tab = name => fireEvent.click(script.getByRole("tab", { name }));
  const click = name => fireEvent.click(script.getByRole("button", { name }));
  tab("Chapitre");
  click("Utiliser cette trame");
  click("Carte · Le secret");
  click("Replier · Détails de la carte");
  tab("Série");
  click("Idée libre");
  type(script.getByLabelText("Titre de la carte"), "Le gardien");
  tab("Références IA");
  tab("Chapitre");
  expect(script.getByRole("button", { name: "Carte · Le secret", pressed: true })).toBeTruthy();
  click("Déplier · Détails de la carte");
  tab("Série");
  expect(script.getByLabelText("Titre de la carte").value).toBe("Le gardien");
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

test("partir d’une séquence existante conserve le scénario et relie la bonne planche webtoon", async () => {
  const page = { ...newPage("Séquence 1", { width: 1080, height: 1900 }), scene: "La tempête arrive" };
  const scenario = "Le bateau cherche un abri.";
  await writeDraft(currentDraftKey, { draftKey: crypto.randomUUID(), comic: { title: "L’orage", pages: [page], scenario, webtoon: true } });
  const studio = await mount();
  await openView(studio.ui, "Trame");
  const script = within(await studio.ui.findByRole("dialog", { name: "Trame" }));
  const click = name => fireEvent.click(script.getByRole("button", { name }));
  click("Choisir un modèle");
  click("Reprendre le chapitre");
  click("Partir de ma séquence");
  expect(script.getByLabelText("Titre de la carte").value).toBe(page.scene);
  expect(script.getByRole("button", { name: "Carte · La tempête arrive" }).getAttribute("aria-description"))
    .toContain("Séquence associée");
  click("Voir les dialogues de la scène");
  expect(script.getByLabelText("Indications de scène · Séquence 1").value).toBe(page.scene);
  await waitFor(async () => {
    const { comic } = await readDraft(currentDraftKey);
    expect(comic.plot.beats[0].pageId).toBe(page.id);
    expect(comic.pages).toHaveLength(1);
    expect(comic.scenario).toBe(scenario);
  });
});
