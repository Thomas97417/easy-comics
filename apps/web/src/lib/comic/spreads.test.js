import { expect, test } from "bun:test";
import { newPage } from "./model";
import { decodeComicFile, encodeComicFile } from "./project-file";
import { readingPosition } from "./reader";
import { pageSpread, panoramaLayers } from "./spreads";

test("la navigation couvre toutes les pages une fois, dans les deux sens, avec ou sans couverture", () => {
  for (const alone of [false, true]) {
    for (const count of [1, 2, 3, 4, 5, 99, 100]) {
      const starts = [];
      const pages = [];
      let current = 0;
      while (current !== null) {
        const pos = readingPosition("spread", current, count, alone);
        expect(pos.first).toBe(current);
        expect(pos.previous).toBe(starts.at(-1) ?? null);
        expect(pos.lastStart).toBeLessThan(count);
        if (alone && !current) expect(pos.last).toBe(0);
        starts.push(current);
        pages.push(current);
        if (pos.last !== current) pages.push(pos.last);
        current = pos.next;
      }
      expect(pages).toEqual(Array.from({ length: count }, (_, i) => i));
      expect(readingPosition("spread", count - 1, count, alone).first).toBe(starts.at(-1));
      expect(readingPosition("page", 0, count, alone).last).toBe(0);
    }
  }
});

test("l’archive conserve le sens du manga, l’ordre logique et la source commune des deux cadrages", async () => {
  const pages = [newPage("Couverture"), newPage("A"), newPage("B", { width: 750, height: 900 }), newPage("Fin")];
  const comic = { title: "L’orage", pages, firstPageAlone: true, readingDirection: "rtl" };
  expect(pageSpread(comic, pages[0].id)).toBeUndefined();
  expect(pageSpread(comic, pages[3].id)).toBeUndefined();
  expect(pageSpread({ ...comic, webtoon: true }, pages[1].id)).toBeUndefined();
  expect(pageSpread({ ...comic, readingDirection: "ltr" }, pages[2].id).left).toBe(pages[1]);
  const pair = pageSpread(comic, pages[1].id);
  expect(pair.left).toBe(pages[2]);
  expect(pair.right).toBe(pages[1]);
  const source = new File(["panorama"], "ville.png", { type: "image/png" });
  const layers = panoramaLayers(pair, source, { naturalWidth: 3500, naturalHeight: 2000 });
  for (const page of [pair.left, pair.right]) page.layers.push(layers.get(page.id));
  const result = await decodeComicFile(encodeComicFile(comic));
  expect(result).toMatchObject({ firstPageAlone: true, readingDirection: "rtl" });
  expect(result.pages.map(p => p.name)).toEqual(["Couverture", "A", "B", "Fin"]);
  const left = result.pages[2].layers[0], right = result.pages[1].layers[0];
  expect(left.source).toBe(right.source);
  expect(left.id).not.toBe(right.id);
  expect(left.width).toBe(750);
  expect(right.imagePlacement).toEqual({ ...left.imagePlacement, x: left.imagePlacement.x - left.width });
  expect(left.imagePlacement.width).toBeGreaterThanOrEqual(pair.width);
  expect(left.imagePlacement.height).toBeGreaterThanOrEqual(pair.height);
});
