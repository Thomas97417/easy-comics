import { expect, test } from "bun:test";
import { newImage, newPage, newText } from "../model";
import { draftImageInputs, layerAtPoint, layerImage, limitDraftImages } from "./annotation-images";
import { studioRequest } from "./studio-annotations";

function image(page, name) {
  return newImage(page, new File(["drawing"], name + ".png"), { naturalWidth: 450, naturalHeight: 140 });
}

function note(page, layer) {
  return { pageId: page.id, studio: { layerId: layer.id }, label: layer.name, text: "Plus de contraste." };
}

test("une case annotée inclut le dessin visible, les annotations de texte et d’interface restent sans image", () => {
  const page = newPage("Ouverture");
  const frame = image(page, "Le signal");
  const text = newText(page, "text");
  const bubble = newText(page, "bubble");
  const group = {
    id: "case", kind: "group", panel: true, name: "Le signal",
    layers: [frame, text, bubble, { ...image(page, "Masqué"), hidden: true }, { ...image(page, "Transparent"), opacity: 0 }],
  };
  page.layers.push(group);
  const request = (...notes) => studioRequest({ pages: [page] }, page, notes);
  expect(request(note(page, group), note(page, frame)).images).toEqual([layerImage(page.id, frame, 0)]);
  expect(request(note(page, frame)).notice).toBeUndefined();
  expect(request(note(page, text), note(page, bubble), { pageId: page.id, studio: {} },
    { pageId: page.id, studio: { ui: true, layerId: frame.id } }).images).toEqual([]);
  expect(layerAtPoint(page, { x: 1, y: 1 })).toBeUndefined();
  expect(layerAtPoint(page, { x: page.width / 2, y: page.height / 2 })).toBe(bubble);
  frame.hidden = true;
  expect(request(note(page, group)).images).toEqual([]);
  expect(layerAtPoint(page, { x: page.width / 2, y: page.height / 2 })).toBeUndefined();
});

test("l’envoi suit les pages annotées et annonce la limite sans supprimer de note", () => {
  const active = newPage("Page 1");
  const other = newPage("Page 2");
  const comic = { pages: [active, other] };
  active.layers.push(image(active, "Départ"));
  other.layers.push(...Array.from({ length: 5 }, (_, i) => image(other, "Image " + i)));
  const notes = other.layers.map((layer) => note(other, layer));
  const result = studioRequest(comic, active, notes);
  expect(result.page).toBe(other);
  const { images, notice } = limitDraftImages(result.images);
  expect(images.map((item) => item.image)).toEqual(other.layers.slice(0, 4));
  expect(notice).toContain("4 premières images sur 5");
  expect(result.annotations).toHaveLength(5);
  const mixed = studioRequest(comic, active, [note(active, active.layers[0]), notes[0]]);
  expect(mixed.page).toBe(active);
  expect(mixed.annotations[1].studio.layerId).toBeUndefined();
  expect(mixed.images[1]).toEqual(layerImage(other.id, other.layers[0], 1));
});

test("les images du découpage suivent la proposition et le numéro d’illustration, même entre plusieurs pages", () => {
  const page = newPage("Planche");
  const commands = [
    { tool: "generateImage", pageId: "p1", id: "a" },
    { tool: "addBubble", pageId: "p2", id: "bulle", text: "Bonjour" },
    { tool: "generateImage", pageId: "p2", id: "b" },
    { tool: "generateImage", pageId: "p2", id: "c" },
  ];
  const turn = { _id: "ancien", plan: JSON.stringify({ commands }), outputs: ["première", "seconde"] };
  const notes = [{ commandIndex: 1 }, { sectionId: "b" }, { commandIndex: 2 }, { commandIndex: 3 }, {}]
    .map((target) => ({ ...target, sourceTurnId: turn._id, pageId: "p2" }));
  const result = studioRequest({ pages: [page] }, page, notes, [{ ...turn, _id: "autre", outputs: ["x", "y"] }, turn]);
  expect(result.images).toMatchObject([{ index: 1, file: "seconde" }]);
});

test("un dessin ajouté par suggestion reste une référence si sa page ou sa source change", () => {
  const page = newPage("Ouverture");
  const layer = image(page, "Le signal");
  page.layers.push(layer);
  const pinned = [layerImage(page.id, layer)];
  expect(draftImageInputs(page, pinned).selected).toEqual(new Set([layer.id]));
  expect(draftImageInputs(newPage("Suite"), pinned).attachments).toEqual([layer]);
  page.layers[0] = { ...layer, source: "autre.png" };
  expect(draftImageInputs(page, pinned)).toEqual({ selected: new Set(), attachments: [layer], sources: [], annotations: [] });
});
