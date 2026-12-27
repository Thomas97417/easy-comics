import { expect, mock, test } from "bun:test";
import { act, fireEvent, waitFor, within } from "@testing-library/react/pure";
import { getFunctionName } from "convex/server";
import { createElement } from "react";
import { delayedPage, mockClient, project, setupProjectDom } from "../studio/projects/project-tabs-test-utils";
import { renderWithRouter } from "./reader/reader-test-utils";
import { CommentActions } from "./comment-actions";
import { ModerationPanel } from "../settings/moderation-panel";

setupProjectDom();

function mount(element, pages = {}) {
  const mutation = mock(async () => null);
  const queries = {};
  for (const [name, items] of Object.entries(pages)) {
    const page = delayedPage();
    page.resolve(items);
    queries["comicInteractions:" + name] = page;
  }
  const client = mockClient(project, { mutation, queries });
  const auth = { isAuthenticated: true, isLoading: false, fetchAccessToken: async () => "test" };
  client.useAuth = () => auth;
  const ui = renderWithRouter(element, client);
  return { ui, mutation };
}

test("signaler un commentaire demande un motif et ne propose pas de modifier le texte d’autrui", async () => {
  const comment = { _id: "msg", authorName: "Noa", body: "Avis", own: false, canBlock: true, canRemove: false };
  const { ui, mutation } = mount(createElement(CommentActions, { comment }));
  fireEvent.mouseDown(ui.getByRole("button", { name: /Options du commentaire/ }), { button: 0 });
  const report = await ui.findByRole("menuitem", { name: "Signaler" });
  expect(ui.queryByRole("menuitem", { name: "Modifier" })).toBeNull();
  expect(ui.getByRole("menuitem", { name: "Bloquer ce membre" })).toBeTruthy();
  fireEvent.click(report);
  const dialog = within(await ui.findByRole("dialog"));
  const submit = dialog.getByRole("button", { name: "Envoyer le signalement" });
  expect(submit.disabled).toBe(true);
  const input = dialog.getByLabelText("Motif");
  input.focus();
  fireEvent.input(input, { target: { value: "Harcèlement" } });
  fireEvent.keyUp(input, { key: "t" });
  await act(async () => fireEvent.click(submit));
  expect(getFunctionName(mutation.mock.calls[0][0])).toBe("comicInteractions:report");
  expect(mutation.mock.calls[0][1]).toEqual({ commentId: "msg", reason: "Harcèlement" });
});

test("l’écran de modération distingue le texte signalé, sa correction et la liste de blocage", async () => {
  const { ui, mutation } = mount(createElement(ModerationPanel), {
    reports: [{ _id: "r", _creationTime: 1, commentId: "msg", reason: "Hors sujet", original: "Avant",
      title: "Envol", author: "Noa", body: "Après", publicationId: "chapitre" }],
    blocked: [{ _id: "b", name: "Alex" }],
  });
  expect(await ui.findByText("Avant")).toBeTruthy();
  expect(ui.getByText(/Après/)).toBeTruthy();
  fireEvent.click(ui.getByRole("button", { name: "Supprimer le commentaire" }));
  expect(mutation).not.toHaveBeenCalled();
  fireEvent.click(ui.getByRole("button", { name: "Annuler" }));
  await act(async () => fireEvent.click(ui.getByRole("button", { name: "Débloquer" })));
  expect(getFunctionName(mutation.mock.calls[0][0])).toBe("comicInteractions:unblock");
  expect(mutation.mock.calls[0][1]).toEqual({ id: "b" });
});

test("la fermeture du compte conserve tout par défaut et annuler réinitialise les trois choix", async () => {
  window.PointerEvent ??= window.MouseEvent;
  const { default: DeleteAccountCard } = await import("../settings/delete-account-card");
  const { ui } = mount(createElement(DeleteAccountCard, { ownerId: "creator" }));
  const open = async () => {
    fireEvent.click(ui.getByRole("button", { name: "Supprimer le compte" }));
    return within(await ui.findByRole("alertdialog"));
  };
  const dialog = await open();
  const choices = dialog.getAllByRole("checkbox");
  expect(choices.map(box => box.getAttribute("aria-checked"))).toEqual(["false", "false", "false"]);
  fireEvent.click(choices[1]);
  expect(choices.map(box => box.getAttribute("aria-checked"))).toEqual(["false", "true", "false"]);
  fireEvent.click(dialog.getByRole("button", { name: "Annuler" }));
  await waitFor(() => expect(!!ui.queryByRole("alertdialog")).toBe(false));
  const reopened = await open();
  expect(reopened.getAllByRole("checkbox").every(box => box.getAttribute("aria-checked") === "false")).toBe(true);
});
