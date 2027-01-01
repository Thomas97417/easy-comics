import { expect, spyOn, test } from "bun:test";
import { act, fireEvent, within } from "@testing-library/react/pure";
import { defaultOptions } from "@my-better-t-app/backend/agent/commands";
import { getFunctionName } from "convex/server";
import { annotationLabel } from "@/lib/comic/agent/annotations";
import { mount, project, setupProjectTabs } from "../../projects/project-tabs-test-utils";
import { openView } from "../../views/view-test-utils";

setupProjectTabs();

const result = (value) => ({ localQueryResult: () => value, onUpdate: () => () => {} });
const queries = {
  "auth:getCurrentUser": result({ _id: project.ownerId }),
  "agent/keys:connection": result({ connected: true }),
  "agent/studio:conversations": result([{ title: "Test", working: false }]),
  "agent/studio:get": result({ settings: defaultOptions, cards: [] }),
  "agent/studio:messages": result({ page: [], isDone: true, continueCursor: "" }),
};

function type(field, value) {
  fireEvent.focusIn(field);
  fireEvent.change(field, { target: { value } });
  fireEvent.keyUp(field, { key: "End" });
}

test("un clic dans l’atelier annote le calque ou la commande sans les activer et envoie dans le fil sélectionné", async () => {
  const sent = [];
  const mutation = async (name, args) => { if (getFunctionName(name) === "agent/turns:send") sent.push(args); };
  const { ui, button } = await mount(project, "/atelier", "L’orage", { queries, mutation });
  const click = async (name) => act(async () => fireEvent.click(button(name)));
  const input = () => ui.getByRole("textbox", { name: "Modification demandée" });
  await openView(ui, "Aperçu");
  await click("Planches");
  await click("Ajouter un texte");
  const board = ui.getByRole("img", { name: "Planche Ouverture" }).parentElement;
  const layer = board.querySelector("[data-layer-id]");
  const canvas = board.querySelector("canvas");
  let top = 50;
  board.getBoundingClientRect = () => ({ left: 100, top, width: canvas.width / 2, height: canvas.height / 2 });
  const viewport = board.closest(".studio-scroll-area");
  viewport.getBoundingClientRect = () => ({ left: 0, top: 0, right: 900, bottom: 800 });
  await click("Annoter avec l’IA");
  await ui.findByRole("group", { name: "Outils d’annotation" });
  expect(button("Envoyer à l’IA").disabled).toBe(true);
  await act(async () => {
    fireEvent.pointerDown(layer, { button: 0, isPrimary: true });
    fireEvent.click(layer, { clientX: 200, clientY: 190 });
  });
  expect(ui.getByText("Ouverture · Texte")).toBeTruthy();
  type(input(), "Décale le titre.");
  await click("Ajouter l’annotation");
  expect(button("Annotation 1 · Ouverture · Texte").style.left).toBe("200px");
  top = -200;
  fireEvent.scroll(viewport);
  expect(ui.queryByRole("button", { name: /Annotation 1 ·/ })).toBeNull();
  top = 0;
  fireEvent.scroll(viewport);
  expect(button(/Annotation 1 ·/).style.top).toBe("140px");
  await click("Masquer les repères");
  expect(ui.queryByRole("button", { name: /Annotation 1 ·/ })).toBeNull();
  await click("Afficher les repères");
  await click(/Annotation 1 ·/);
  expect(input().value).toBe("Décale le titre.");
  type(input(), "Centre le titre.");
  await click("Enregistrer l’annotation");
  await click("Aperçu");
  expect(ui.getByText("Atelier · Aperçu")).toBeTruthy();
  type(input(), "Comment prévisualiser ?");
  await act(async () => fireEvent.keyDown(input(), { key: "Enter" }));
  await click("2 annotations");
  expect(within(ui.getByRole("dialog")).getByText("Centre le titre.")).toBeTruthy();
  await click("Voir dans le chat");
  const field = ui.getByRole("textbox", { name: "Message à l’agent" });
  expect(ui.queryByText("Corriger le texte")).toBeNull();
  await click("Limiter les modifications");
  expect(field.value).toBe("Modifie uniquement les éléments annotés.");
  expect(sent).toHaveLength(0);
  type(field, "Brouillon distinct");
  await click("Annoter avec l’IA");
  await click("Envoyer à l’IA");
  expect(sent).toHaveLength(1);
  expect(sent[0]).toMatchObject({
    text: "", attachments: [], sources: [],
    annotations: [
      { pageId: board.dataset.annotationPage, label: "Ouverture · Texte", studio: { layerId: layer.dataset.layerId, point: { x: 200, y: 280 } }, text: "Centre le titre." },
      { studio: { ui: true }, label: "Atelier · Aperçu", text: "Comment prévisualiser ?" },
    ],
  });
  expect(sent[0].revisionOf).toBeUndefined();
  expect(field.value).toBe("Brouillon distinct");
  expect(ui.queryByRole("group", { name: "Outils d’annotation" })).toBeNull();
});

test("les anciennes annotations masquent uniquement les coordonnées du clic", () => {
  const label = "Page 1 · La ville basse · 674, 376 px";
  expect(annotationLabel({ label, studio: { point: { x: 674, y: 376 } } })).toBe("Page 1 · La ville basse");
  expect(annotationLabel({ label, studio: {} })).toBe(label);
});

test("sans compte, les notes restent locales et Échap ferme la bulle puis quitte le mode", async () => {
  const { ui, button } = await mount();
  await openView(ui, "Aperçu");
  fireEvent.click(button("Planches"));
  fireEvent.click(button("Annoter avec l’IA"));
  await ui.findByRole("group", { name: "Outils d’annotation" });
  await act(async () => fireEvent.click(button(/Interlude.*calque/)));
  const field = ui.getByRole("textbox", { name: "Modification demandée" });
  type(field, "Plus de contraste");
  await act(async () => fireEvent.click(button("Ajouter l’annotation")));
  expect(button("Envoyer à l’IA").disabled).toBe(true);
  expect(ui.getByText(/Connectez-vous à Trame pour envoyer/)).toBeTruthy();
  await act(async () => fireEvent.click(button("Aperçu")));
  await act(async () => fireEvent.keyDown(ui.getByRole("textbox", { name: "Modification demandée" }), { key: "Escape" }));
  expect(button("1 annotation")).toBeTruthy();
  fireEvent.keyDown(window, { key: "Escape" });
  expect(ui.queryByRole("group", { name: "Outils d’annotation" })).toBeNull();
  fireEvent.click(button("Annoter avec l’IA"));
  expect(button("1 annotation")).toBeTruthy();
  expect(ui.getByRole("img", { name: "Planche Ouverture" })).toBeTruthy();
  await act(async () => fireEvent.click(button("Effacer les annotations de l’atelier")));
  await act(async () => fireEvent.click(button("Effacer")));
  expect(ui.getByText("Choisir une zone")).toBeTruthy();
});

test("l’envoi suit la planche annotée et refuse un calque disparu", async () => {
  const sent = [];
  const mutation = async (name, args) => { if (getFunctionName(name) === "agent/turns:send") sent.push(args); };
  const { ui, button } = await mount(project, "/atelier", "L’orage", { queries, mutation });
  const click = async (name) => act(async () => fireEvent.click(button(name)));
  const add = async (text) => {
    type(ui.getByRole("textbox", { name: "Modification demandée" }), text);
    await click("Ajouter l’annotation");
  };
  await click("Ajouter un texte");
  await click("Annoter avec l’IA");
  await ui.findByRole("group", { name: "Outils d’annotation" });
  await click(/Interlude.*calque/);
  await add("Ajoute une marge.");
  await click("Texte");
  await add("Inspire-toi du lettrage.");
  expect(ui.getByRole("group", { name: "Outils d’annotation" }).parentElement.textContent).toContain("Seule « Ouverture » sera modifiable");
  await click("Terminer");
  await click("Annuler");
  await click("Annoter avec l’IA");
  expect(button("Envoyer à l’IA").disabled).toBe(true);
  expect(ui.getByRole("alert").textContent).toContain("Une zone annotée est absente du projet");
  await click("2 annotations");
  await click("Retirer l’annotation · Ouverture · Texte");
  await act(async () => fireEvent.keyDown(ui.getByRole("dialog"), { key: "Escape" }));
  await click("Envoyer à l’IA");
  expect(sent).toHaveLength(1);
  const context = JSON.parse(sent[0].context);
  expect(context.pages.find(({ id }) => id === context.active).name).toBe("Interlude");
  expect(context.selection).toEqual([]);
  expect(sent[0].annotations).toEqual([
    { pageId: context.active, label: "Interlude", text: "Ajoute une marge.", studio: {} },
  ]);
});

test("la barre d’annotation et le chat joignent le dessin visé une seule fois à l’envoi", async () => {
  const { currentDraftKey, writeDraft } = await import("@/lib/comic/storage");
  const { newImage, newPage } = await import("@/lib/comic/model");
  const files = await import("@/lib/comic/agent/files");
  const upload = spyOn(files, "uploadReference").mockResolvedValue("source");
  const page = newPage("Ouverture");
  const image = newImage(page, new File(["dessin"], "Le signal.png"), { naturalWidth: 450, naturalHeight: 140 });
  page.layers.push(image);
  const draftKey = crypto.randomUUID();
  await writeDraft(currentDraftKey, { draftKey, comic: { title: "L’orage", pages: [page] } });
  const sent = [];
  const mutation = async (name, args) => { if (getFunctionName(name) === "agent/turns:send") sent.push(args); };
  const { ui, button } = await mount(project, "/atelier", "L’orage", { queries, mutation });
  const click = async (name) => act(async () => fireEvent.click(button(name)));
  const board = ui.getByRole("img", { name: "Planche Ouverture" }).parentElement;
  board.getBoundingClientRect = () => ({ left: 0, top: 0, width: page.width, height: page.height });
  const layer = board.querySelector("[data-layer-id]");
  let uploads = 0;
  for (const mode of ["bar", "chat", "removeInBar", "removeInChat"]) {
    await click("Annoter avec l’IA");
    await ui.findByRole("group", { name: "Outils d’annotation" });
    for (const offset of [10, 30]) {
      await act(async () => fireEvent.click(layer, { clientX: image.x + offset, clientY: image.y + 10 }));
      type(ui.getByRole("textbox", { name: "Modification demandée" }), "Ajoute une lumière.");
      await click("Ajouter l’annotation");
    }
    expect(upload).toHaveBeenCalledTimes(uploads);
    const toolbar = within(ui.getByRole("group", { name: "Outils d’annotation" }).parentElement);
    expect(toolbar.queryByText(/image sera jointe/)).toBeNull();
    const preview = toolbar.getByRole("button", { name: "Agrandir « Le signal »" });
    expect(preview.querySelector("img")).toBeTruthy();
    if (mode === "bar") {
      await act(async () => fireEvent.click(preview));
      const dialog = await ui.findByRole("dialog", { name: "Le signal" });
      expect(within(dialog).getByRole("img", { name: "Le signal" })).toBeTruthy();
      await act(async () => fireEvent.keyDown(dialog, { key: "Escape" }));
      expect(button("2 annotations")).toBeTruthy();
    }
    if (mode === "removeInBar") {
      fireEvent.click(toolbar.getByRole("button", { name: "Retirer Le signal" }));
      expect(toolbar.queryByRole("list", { name: "Pièces jointes" })).toBeNull();
    }
    if (mode !== "bar") {
      await click("2 annotations");
      await click("Voir dans le chat");
      if (mode === "removeInBar") expect(ui.queryByRole("list", { name: "Pièces jointes" })).toBeNull();
      else expect(button("Agrandir « Le signal »")).toBeTruthy();
      const references = button(/^Références ·/);
      expect(references.textContent).toContain("2 annotations");
      if (mode === "removeInChat") await click("Retirer Le signal");
      expect(references.textContent.includes("1 pièce jointe")).toBe(mode === "chat");
      await click("Envoyer");
    } else await click("Envoyer à l’IA");
    const included = mode === "bar" || mode === "chat";
    if (included) uploads++;
    expect(upload).toHaveBeenCalledTimes(uploads);
    expect(sent.at(-1).annotations).toHaveLength(2);
    expect(sent.at(-1).sources).toEqual(included ? [{ layerId: image.id, file: "source" }] : []);
    expect(sent.at(-1).attachments).toEqual([]);
    expect(JSON.parse(sent.at(-1).context).selection).toEqual([]);
  }
  expect(sent).toHaveLength(4);
});
