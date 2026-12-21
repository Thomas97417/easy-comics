import { expect, test } from "bun:test";
import { fillFrame, newPage, newPanel, newText } from "./model";
import { splitPanel } from "./panels/contents";
import { cutPolygons, cuts, framePoint } from "./panels/geometry";
import { selectionEdits, selectionFrame } from "./selection-transform";

const page = newPage("Planche");
const panel = newPanel(page, { x: 120, y: 200, width: 600, height: 300 });

function transform(layers, patch, handle) {
  const edits = selectionEdits(layers, selectionFrame(layers), patch, handle);
  return layers.map((layer, index) => ({ ...layer, ...edits[index].patch }));
}

test("les quatre cadrages du panorama restent raccords après rotation et mise à l’échelle", () => {
  const image = { ...fillFrame(panel, new Blob()), flipX: true, rotation: 17 };
  const placement = { x: -40, y: -70, width: 800, height: 480 };
  const parts = cutPolygons(image, cuts.slice(0, 2).map((cut) => ({ ...cut, gap: 12 })));
  const pieces = splitPanel([image], image.id, parts, placement);
  const rotated = transform(pieces, { rotation: -42 });
  const resized = transform(rotated, { height: 450 }, { x: 1, y: 1 });
  const origin = (layer) => framePoint(layer, {
    x: layer.imagePlacement.x / layer.width,
    y: layer.imagePlacement.y / layer.height,
  });
  expect(resized).toHaveLength(4);
  const expected = transform([{ ...image, imagePlacement: placement }], { rotation: -42 });
  const [whole] = transform(expected, { width: 900 }, { x: 1, y: 1 });
  for (const piece of resized) {
    expect(piece.rotation).toBe(-42);
    expect(piece.flipX).toBe(true);
    expect(piece.imagePlacement.width).toBeCloseTo(1200);
    expect(origin(piece).x).toBeCloseTo(origin(whole).x, 8);
    expect(origin(piece).y).toBeCloseTo(origin(whole).y, 8);
  }
});

test("des angles différents restent relatifs et le texte masqué suit sans déplacer le centre", () => {
  const caption = { ...newText(page, "text"), x: 600, y: 100, rotation: 25, fontSize: 24 };
  const hidden = { ...caption, id: "invisible", x: 5000, hidden: true };
  const layers = [panel, caption, hidden];
  const frame = selectionFrame(layers);
  expect(frame).toEqual(selectionFrame([panel, caption]));
  const resized = transform(layers, { width: frame.width * 1.5 });
  const rotated = transform(resized, { rotation: 170 });
  expect(rotated[1].rotation).toBe(-165);
  expect(rotated[1].fontSize).toBeCloseTo(36);
  expect(rotated[2].fontSize).toBeCloseTo(36);
  const bounds = selectionFrame(rotated);
  expect(bounds.x).toBeCloseTo(frame.x);
  expect(bounds.y).toBeCloseTo(frame.y);
  expect(bounds.height).toBeCloseTo(frame.height * 1.5);
  const restored = transform(transform(rotated, { rotation: 0 }), { width: frame.width });
  restored.forEach((item, index) => {
    expect(item.x).toBeCloseTo(layers[index].x, 8);
    expect(item.y).toBeCloseTo(layers[index].y, 8);
  });
});
