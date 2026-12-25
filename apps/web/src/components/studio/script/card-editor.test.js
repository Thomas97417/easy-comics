import { expect, test } from "bun:test";
import { fireEvent, waitFor } from "@testing-library/react/pure";
import { cardText } from "@my-better-t-app/backend/story-content";
import { currentDraftKey, readDraft } from "@/lib/comic/storage";
import { mount, setupProjectTabs } from "../projects/project-tabs-test-utils";
import { openBoard } from "./board-test-utils";

setupProjectTabs();

async function setup(series = false) {
  // JSDOM ne mesure pas les plages de texte utilisées pour faire défiler le curseur.
  window.Range.prototype.getClientRects ??= () => [];
  window.Range.prototype.getBoundingClientRect ??= () => new window.DOMRect();
  const board = await openBoard(await mount());
  if (series) board.tab("Série");
  board.click("Utiliser cette trame");
  const content = () => board.dialog.getByRole("textbox", { name: "Déroulé de la carte" });
  await board.dialog.findByLabelText("Déroulé de la carte");
  const card = board.dialog.getByRole("button", { name: "Carte · La promesse" });
  const draft = async () => (await readDraft(currentDraftKey)).comic[series ? "seriesPlot" : "plot"].beats[0].body;
  return { ...board, content, card, draft };
}

function selectAll(field) {
  field.focus();
  const mac = /Mac/.test(navigator.platform);
  fireEvent.keyDown(field, { key: "a", ctrlKey: !mac, metaKey: mac, keyCode: 65 });
}

function paste(field, text) {
  fireEvent.paste(field, {
    clipboardData: { files: [], getData: type => type === "text/plain" ? text : "" },
  });
}

test("un collage de texte brut reste littéral, respecte la limite et se sauvegarde sans déplacer le curseur", async () => {
  const { content, click, draft, dialog } = await setup();
  const field = content();
  const text = "<b>À l’aube</b>\n**La ville**";
  selectAll(field);
  paste(field, text);
  expect(field.querySelector("b, strong")).toBeNull();
  expect(field.querySelectorAll("p")).toHaveLength(2);
  await waitFor(async () => expect(await draft()).toBe(text), { timeout: 3500 });
  expect(document.activeElement).toBe(field);
  expect(window.getSelection().isCollapsed).toBe(true);
  paste(field, "x".repeat(6000));
  expect(dialog.getByText("Le contenu est limité à 6 000 caractères.")).toBeTruthy();
  expect(field.textContent).toBe(text.replace("\n", ""));
  selectAll(field);
  click("Barré");
  expect(field.querySelectorAll("s")).toHaveLength(2);
  expect(dialog.queryByText("Le contenu est limité à 6 000 caractères.")).toBeNull();
});

test("les styles se combinent sur la sélection, restent visibles sur la carte et se relisent dans le fil", async () => {
  const { click, content, card, dialog, draft } = await setup();
  const text = content().textContent;
  selectAll(content());
  click("Gras");
  click("Italique");
  expect(content().querySelector("strong em, em strong")?.textContent).toBe(text);
  expect(card.querySelector("strong em, em strong")?.textContent).toBe(text);
  expect(dialog.queryByText("4 cartes sélectionnées")).toBeNull();
  await waitFor(async () => {
    const body = await draft();
    expect(typeof body).toBe("object");
    expect(cardText(body)).toBe(text);
  });
  click("Suivre le fil");
  const panel = dialog.getByLabelText("Écriture du scénario");
  expect(panel.querySelector("strong em, em strong")?.textContent).toBe(text);
  click("Modifier");
  selectAll(content());
  click("Effacer la mise en forme");
  expect(content().querySelector("strong, em")).toBeNull();
  await waitFor(async () => expect(await draft()).toBe(text));
  click("Annuler");
  expect(content().querySelector("strong em, em strong")?.textContent).toBe(text);
  click("Rétablir");
  expect(content().querySelector("strong, em")).toBeNull();
});

test("les listes d’une série se convertissent et conservent leurs styles en passant au chapitre", async () => {
  const { click, content, card, draft } = await setup(true);
  const text = content().textContent;
  selectAll(content());
  click("Souligné");
  click("Liste à puces");
  expect(content().querySelector("ul li u")?.textContent).toBe(text);
  expect(card.textContent).toContain("• " + text);
  click("Liste numérotée");
  expect(content().querySelector("ol li u")?.textContent).toBe(text);
  await waitFor(async () => expect(cardText(await draft())).toBe("1. " + text));
  click("Développer dans ce chapitre");
  await waitFor(() => expect(content().querySelector("ol li u")?.textContent).toBe(text));
});
