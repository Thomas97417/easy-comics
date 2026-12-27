import { expect, spyOn, test } from "bun:test";
import { act, fireEvent, waitFor, within } from "@testing-library/react/pure";
import { toast } from "@/components/ui/toast";
import * as narrative from "@/lib/comic/agent/narrative";
import { withStudio } from "./conversations-test-utils";

const preparing = "Préparation de la demande…";
const message = { name: "Votre message" };

test("le premier message est visible avant la préparation et reste unique à la confirmation", () =>
  withStudio(async ({ agent, agents, ui, field, typeMessage }) => {
    fireEvent.click(agents());
    await ui.findByRole("textbox", { name: "Message à l’agent" });
    const preparation = Promise.withResolvers();
    const confirmation = Promise.withResolvers();
    const prepare = spyOn(narrative, "prepareNarrative").mockReturnValueOnce(preparation.promise);
    const save = agent.client.mutation;
    const mutation = spyOn(agent.client, "mutation").mockImplementationOnce(async (...args) => {
      const id = await save(...args);
      await confirmation.promise;
      return id;
    });
    try {
      fireEvent.click(ui.getByRole("button", { name: /^Références/ }));
      fireEvent.click(ui.getByRole("button", { name: "Retour à la conversation" }));
      typeMessage("  Dessine le port.  ");
      fireEvent.keyDown(field(), { key: "Enter" });
      const bubble = ui.getByRole("article", message);
      expect(within(bubble).getByText("Dessine le port.")).toBeTruthy();
      expect(ui.getByText(preparing).getAttribute("role")).toBe("status");
      expect(ui.queryByText("Nouvelle demande")).toBeNull();
      expect(field().value).toBe("");
      expect(agent.sent).toHaveLength(0);
      typeMessage("Puis le phare.");
      fireEvent.keyDown(field(), { key: "Enter" });
      expect(ui.getByRole("button", { name: "Envoyer" }).disabled).toBe(true);

      await act(async () => preparation.resolve([]));
      expect(agent.sent).toHaveLength(1);
      expect(agent.sent[0].text).toBe("Dessine le port.");
      expect(ui.getByRole("article", message)).toBe(bubble);
      expect(ui.queryByText(preparing)).toBeNull();
      expect(ui.getByText("Préparation de la proposition…")).toBeTruthy();
      await act(async () => confirmation.resolve());
      expect(ui.getByRole("article", message)).toBe(bubble);
      expect(field().value).toBe("Puis le phare.");
    } finally {
      preparation.resolve([]);
      confirmation.resolve();
      prepare.mockRestore();
      mutation.mockRestore();
    }
  }, { implicit: true }));

test("un échec de transfert retire la bulle et restitue le texte et la pièce jointe", () =>
  withStudio(async ({ agent, agents, ui, field, typeMessage }) => {
    fireEvent.click(agents());
    await ui.findByRole("textbox", { name: "Message à l’agent" });
    const files = await import("@/lib/comic/agent/files");
    const transfer = Promise.withResolvers();
    const upload = spyOn(files, "uploadReference").mockReturnValueOnce(transfer.promise);
    const error = spyOn(toast, "error").mockImplementation(() => "toast");
    try {
      const form = field().form;
      const image = new File(["image"], "Phare.png", { type: "image/png" });
      fireEvent.change(form.querySelector('input[type="file"]'), { target: { files: [image] } });
      const text = "  Éclaire le phare.\n";
      typeMessage(text);
      const references = ui.getByRole("button", { name: /^Références/ });
      expect(references.textContent).toContain("Cet envoi uniquement");
      expect(references.textContent).toContain("Phare.png");
      expect(within(references).getByText("2")).toBeTruthy();
      fireEvent.click(references);
      expect(ui.getByRole("list", { name: "Pour ce message uniquement" }).textContent).toContain("Phare.png");
      fireEvent.click(ui.getByRole("button", { name: "Retour à la conversation" }));
      expect(field().value).toBe(text);
      expect(upload).not.toHaveBeenCalled();
      fireEvent.click(ui.getByRole("button", { name: "Envoyer" }));
      const bubble = within(ui.getByRole("article", message));
      expect(bubble.getByRole("button", { name: "Agrandir « Phare.png »" })).toBeTruthy();
      expect(within(form).queryByRole("list", { name: "Pièces jointes" })).toBeNull();
      expect(field().value).toBe("");
      expect(upload).toHaveBeenCalledTimes(1);
      await act(async () => transfer.reject(new Error("Transfert interrompu")));
      await waitFor(() => expect(error).toHaveBeenCalledTimes(1));
      expect(agent.sent).toHaveLength(0);
      expect(ui.queryByRole("article", message)).toBeNull();
      expect(ui.queryByText(preparing)).toBeNull();
      expect(ui.getByRole("heading", { name: /Que voulez-vous créer/ })).toBeTruthy();
      expect(field().value).toBe(text);
      expect(within(form).getByRole("button", { name: "Retirer Phare.png" }).disabled).toBe(false);
      expect(ui.getByRole("button", { name: "Envoyer" }).disabled).toBe(false);
    } finally {
      upload.mockRestore();
      error.mockRestore();
    }
  }));

test("un refus conserve le nouveau brouillon et le message identique déjà dans le fil", () =>
  withStudio(async ({ agent, agents, ui, field, typeMessage, send }) => {
    fireEvent.click(agents());
    await ui.findByRole("textbox", { name: "Message à l’agent" });
    const text = "Une autre version.";
    await send(text);
    await waitFor(() => expect(agent.sent).toHaveLength(1));
    act(() => agent.finish(undefined, "Voici une variante."));
    const original = ui.getByRole("article", message);
    fireEvent.click(field());
    const confirmation = Promise.withResolvers();
    const mutation = spyOn(agent.client, "mutation").mockReturnValueOnce(confirmation.promise);
    const error = spyOn(toast, "error").mockImplementation(() => "toast");
    try {
      await send(text);
      await waitFor(() => expect(mutation).toHaveBeenCalledTimes(1));
      expect(ui.getAllByRole("article", message)).toHaveLength(2);
      typeMessage("Avec plus de lumière.");
      await act(async () => confirmation.reject(new Error("Envoi refusé")));
      expect(ui.getByRole("article", message)).toBe(original);
      expect(ui.queryByText(preparing)).toBeNull();
      expect(field().value).toBe("Avec plus de lumière.");
      fireEvent.click(ui.getByRole("button", { name: "Insérer le message non envoyé" }));
      expect(field().value).toBe(text + "\nAvec plus de lumière.");
      expect(mutation).toHaveBeenCalledTimes(1);
    } finally {
      mutation.mockRestore();
      error.mockRestore();
    }
  }));
