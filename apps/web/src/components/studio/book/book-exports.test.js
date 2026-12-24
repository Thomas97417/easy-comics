import { expect, spyOn, test } from "bun:test";
import { PDFDocument, PDFName, ReadingDirection } from "pdf-lib";
import { comicPdf, spreadImage } from "@/lib/comic/export";
import { newPage } from "@/lib/comic/model";
import * as paint from "@/lib/comic/paint";
import { pageSpread } from "@/lib/comic/spreads";
import { setupProjectDom } from "../projects/project-tabs-test-utils";

setupProjectDom();

const pages = [newPage("A", { width: 900, height: 1300 }), newPage("B", { width: 700, height: 1100 })];
const comic = { title: "L’orage", pages, readingDirection: "rtl" };

test("l’export PNG d’une paire manga place la planche suivante à gauche à taille réelle", async () => {
  const calls = [];
  spyOn(paint, "paintPage").mockImplementation((canvas, page) => {
    canvas.title = page.name;
    return true;
  });
  const canvas = window.HTMLCanvasElement.prototype;
  canvas.getContext = () => ({
    drawImage: (page, x, y) => calls.push([page.title, page.width, page.height, x, y]),
  });
  canvas.toBlob = function (callback, type) {
    callback(new Blob([`${this.width}×${this.height}`], { type }));
  };
  const result = await spreadImage(pageSpread(comic, pages[0].id));
  expect(result.type).toBe("image/png");
  expect(await result.text()).toBe("1600×1300");
  expect(calls).toEqual([["B", 700, 1100, 0, 0], ["A", 900, 1300, 700, 0]]);
});

test("le PDF conserve la pagination logique et les préférences de lecture", async () => {
  const jpeg = await Bun.file(new URL("../../../../public/email/train.jpg", import.meta.url)).arrayBuffer();
  spyOn(paint, "paintPage").mockReturnValue(true);
  window.HTMLCanvasElement.prototype.toBlob = (callback, type) => callback(new Blob([jpeg], { type }));
  const file = await comicPdf(comic, true);
  const pdf = await PDFDocument.load(await file.arrayBuffer());
  expect(pdf.getPages().map(p => p.getWidth())).toEqual([675, 525]);
  expect(pdf.catalog.getOrCreateViewerPreferences().getReadingDirection()).toBe(ReadingDirection.R2L);
  expect(pdf.catalog.get(PDFName.of("PageLayout")).toString()).toBe("/TwoPageRight");
});
