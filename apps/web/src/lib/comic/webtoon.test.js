import { unzipSync } from "fflate";
import { adaptWebtoon } from "./adapt-webtoon";
import { episodeZip } from "./export";
import { sampleComic } from "./sample";
import { expect, test } from "bun:test";
import { inspectComicFile, sequenceSlices } from "@my-better-t-app/backend/comic-file";
import { contextSchema } from "@my-better-t-app/backend/agent/commands";
import { compose } from "./agent/compose";
import { readProject } from "./agent/project";
import { newPanel } from "./model";
import { decodeComicFile, encodeComicFile } from "./project-file";
import {
  blankComic, coverPage, extendSequence, newSequence, spaceBefore, splitArtwork,
} from "./webtoon";

test("une image longue conserve un seul original, les recadrages sont jointifs et la couverture indépendante", async () => {
  const file = new File(["art"], "nuit.png");
  const pages = splitArtwork(file, 540, 5123, 100);
  const comic = { webtoon: true, pages, title: "Lune", coverPageId: pages[1].id, targetSeries: "serie" };
  pages[1].coverOffset = 100;
  const archive = encodeComicFile(comic);
  const { manifest, slices } = await inspectComicFile(archive);
  expect(manifest.assets).toHaveLength(1);
  expect(pages).toHaveLength(3);
  const copy = await decodeComicFile(archive);
  expect(copy.webtoon).toBe(true);
  expect(copy.targetSeries).toBe("serie");
  let top = 0;
  for (const page of copy.pages) {
    const layer = page.layers[0];
    expect(layer.source).toBe(copy.pages[0].layers[0].source);
    expect(layer.imagePlacement.y + top).toBe(0);
    expect(layer.imagePlacement.height).toBe(10246);
    expect(page.width).toBe(1080);
    top += page.height;
  }
  expect(top).toBe(10246);
  expect(slices.reduce((a, b) => a + b)).toBe(top);
  expect(coverPage(copy)).toMatchObject({ id: pages[1].id, height: 1512 });
  expect(coverPage(copy).layers[0].y).toBe(-100);
  expect(copy.pages[1].layers[0].y).toBe(0);
  expect(() => splitArtwork(file, 540, 5123, 2)).toThrow();
});

test("découpage sans pertes de hauteur, y compris les espaces et les limites", async () => {
  for (const height of [1, 1200, 2160, 2161, 3999, 4000]) {
    for (const gapAfter of [0, 160, 1600]) {
      for (const limit of [1280, 2160]) {
        const slices = sequenceSlices({ width: 1080, height, gapAfter }, limit);
        expect(slices.every((h) => h > 0 && h <= limit)).toBe(true);
        expect(slices.reduce((a, b) => a + b)).toBe(height + gapAfter);
      }
    }
  }
  for (const invalid of [{ width: 800 }, { height: 4001 }, { gapAfter: -1 }, { gapAfter: 1601 }, { height: 0 }]) {
    const comic = blankComic(true);
    Object.assign(comic.pages[0], invalid);
    await expect(inspectComicFile(encodeComicFile(comic))).rejects.toThrow();
  }
  const original = blankComic();
  expect(await decodeComicFile(encodeComicFile(original))).toEqual(original);
});

test("insérer un silence décale les calques éditables, y compris dans les groupes", () => {
  const page = newSequence(0, "dialogue");
  const [first, second] = page.layers;
  const locked = { ...newPanel(page), locked: true, y: second.y + 200 };
  page.layers = [first, { kind: "group", id: "g", layers: [second, locked] }];
  const moved = spaceBefore(page, second.y, 240);
  expect(moved.layers[0]).toBe(first);
  expect(moved.layers[1].layers[0].y).toBe(second.y + 240);
  expect(moved.layers[1].layers[1]).toBe(locked);
  expect(moved.height).toBe(page.height + 240);
  expect(spaceBefore(page, second.y, 3500)).toBe(page);
  expect(extendSequence({ ...page, layers: [{ ...first, y: 1800 }] }).height).toBe(1800 + first.height);
});

test("l’agent conserve le format et refuse une largeur incohérente avant la génération", () => {
  const comic = blankComic(true);
  const page = comic.pages[0];
  page.gapAfter = 720;
  const context = contextSchema.parse(readProject(comic, page, new Set()));
  expect(context.webtoon).toBe(true);
  expect(context.pages[0].gapAfter).toBe(720);
  const request = (width) => compose(comic, { active: page.id, selection: [] }, {
    message: "Suite", commands: [{ tool: "createPage", name: "Rêve", pageId: "p2", width, height: 2400, gapAfter: 160 }],
  }, new Map());
  expect(() => request(800)).toThrow("1080");
  expect(request(1080).comic.pages[1]).toMatchObject({ width: 1080, gapAfter: 160 });
});

test("la copie verticale sépare les cases dans les deux sens et conserve les bulles et l’original", () => {
  const comic = structuredClone(sampleComic);
  comic.targetSeries = "source";
  const ltr = adaptWebtoon(comic, "ltr");
  const rtl = adaptWebtoon(comic, "rtl");
  const ids = (page) => page.layers.map((layer) => layer.id);
  expect(ltr.targetSeries).toBeUndefined();
  const cover = coverPage(ltr);
  expect(cover.height).toBe(1512);
  const scene = cover.layers.find((layer) => layer.id === "la-ville-basse");
  expect(scene.clip.y).toBe(ltr.pages[0].height + 160);
  expect(scene.y).toBeGreaterThan(scene.clip.y);
  expect(ltr.pages.map(ids)).toEqual([
    ["chapter", "title"], ["la-ville-basse", "place"], ["le-messager"], ["la-sentinelle", "dialogue"], ["le-signal"],
  ]);
  expect(ids(rtl.pages[2])).toEqual(["la-sentinelle", "dialogue"]);
  const whole = adaptWebtoon(comic, "whole");
  expect(whole.pages).toHaveLength(1);
  expect(whole.pages[0]).toMatchObject({ width: 1080, height: 1512 });
  expect(comic.pages).toEqual(sampleComic.pages);
  const page = comic.pages[0];
  page.layers = [{ kind: "group", id: "g", name: "Duo", locked: true, layers: page.layers.slice(1, 3) }];
  const group = adaptWebtoon(comic, "rtl").pages[0].layers[0];
  expect(group.locked).toBe(true);
  expect(group.layers[0].width).toBeCloseTo(page.layers[0].layers[0].width * 1.08);
});

test("l’archive ZIP ordonne les images et peint chaque tranche au bon décalage", async () => {
  const previous = globalThis.document;
  let offset;
  const context = {
    setTransform: (...values) => { offset = values[5]; },
    clearRect() {}, fillRect() {}, save() {}, restore() {}, beginPath() {}, rect() {}, clip() {},
  };
  globalThis.document = {
    createElement: () => ({
      getContext: () => context,
      toBlob(done, type) { done(new Blob([JSON.stringify([this.width, this.height, offset])], { type })); },
    }),
  };
  try {
    const comic = blankComic(true);
    comic.pages[0].gapAfter = 80;
    comic.pages.push({ ...newSequence(1), height: 800 });
    const blob = await episodeZip(comic, 1280);
    const files = unzipSync(new Uint8Array(await blob.arrayBuffer()));
    expect(Object.keys(files)).toEqual(["chapitre-001.jpg", "chapitre-002.jpg", "chapitre-003.jpg"]);
    expect(Object.values(files).map((file) => JSON.parse(new TextDecoder().decode(file)))).toEqual([
      [1080, 1000, 0], [1080, 1000, -1000], [1080, 800, 0],
    ]);
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
});
