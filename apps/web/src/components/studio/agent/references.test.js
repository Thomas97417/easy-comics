import { expect, test } from "bun:test";
import { act, fireEvent, within } from "@testing-library/react/pure";
import { withStudio } from "./conversations-test-utils";

test("les fiches de référence restent disponibles sans mémoire et partagent la limite du projet", () =>
  withStudio(async ({ agent, agents, ui, typeMessage, field }) => {
    const button = (name) => ui.getByRole("button", { name });
    const click = (name) => act(async () => fireEvent.click(button(name)));
    const group = (name) => within(ui.getByRole("region", { name }));
    fireEvent.click(agents());
    await ui.findByRole("textbox", { name: "Message à l’agent" });
    typeMessage("Conserve la même ambiance.");
    const references = button(/Références · 7 fiches · Mémoire narrative activée/);
    fireEvent.click(references);
    fireEvent.click(ui.getByRole("switch", { name: /Inclure la mémoire narrative/ }));
    expect(references.getAttribute("aria-label")).toContain("Mémoire narrative désactivée");

    await click("Ajouter un style");
    const name = ui.getByRole("textbox", { name: "Nom" });
    expect(button("Enregistrer").disabled).toBe(true);
    fireEvent.focusIn(name);
    fireEvent.change(name, { target: { value: "Encre bleue" } });
    fireEvent.keyUp(name, { key: "End" });
    await click("Enregistrer");
    expect(group("Styles").getByRole("button", { name: "Modifier Encre bleue" })).toBeTruthy();
    expect(group("Personnages").getByText("Iris 1")).toBeTruthy();
    expect(references.getAttribute("aria-label")).toContain("8 fiches");
    expect(button("Ajouter un personnage").disabled).toBe(true);
    expect(button("Ajouter un style").disabled).toBe(true);

    await click("Modifier Iris 1");
    expect(ui.getByRole("textbox", { name: "Nom" }).value).toBe("Iris 1");
    await click("Style");
    await click("Enregistrer");
    expect(group("Styles").getByText("Iris 1")).toBeTruthy();
    await click("Supprimer Encre bleue");
    await click("Annuler");
    expect(button("Ajouter un style").disabled).toBe(true);
    await click("Supprimer Encre bleue");
    await click("Supprimer");
    expect(group("Styles").queryByText("Encre bleue")).toBeNull();
    expect(button("Ajouter un style").disabled).toBe(false);
    expect(references.getAttribute("aria-label")).toContain("7 fiches · Mémoire narrative désactivée");
    fireEvent.keyDown(button("Ajouter un style"), { key: "Escape" });
    expect(document.activeElement).toBe(references);
    expect(field().value).toBe("Conserve la même ambiance.");
    expect(agent.memories).toEqual([]);
  }, {
    cards: Array.from({ length: 7 }, (_, i) => ({
      _id: String(i), name: "Iris " + (i + 1), kind: "character", description: "Hologramme bleu",
    })),
  }));
