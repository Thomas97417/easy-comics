import { expect, test } from "bun:test";
import { contextSchema } from "@my-better-t-app/backend/agent/commands";
import { inspectComicFile } from "@my-better-t-app/backend/comic-file";
import { readProject } from "../agent/project";
import { decodeComicFile, encodeComicFile } from "../project-file";
import { sampleBySlug, webtoonSamples } from "@my-better-t-app/backend/collection/webtoons";
import { sampleEpisode } from "./stories";

for (const story of webtoonSamples) {
  test(story.title + " s’ouvre et se sauvegarde comme un webtoon modifiable", async () => {
    expect(sampleBySlug(story.slug)).toBe(story);
    const comic = sampleEpisode(story);
    const file = encodeComicFile(comic);
    const { slices } = await inspectComicFile(file);
    const copy = await decodeComicFile(file);
    expect(copy).toEqual(comic);
    expect(copy.pages).toHaveLength(6);
    expect(copy.webtoon).toBe(true);
    const height = copy.pages.reduce((total, page) => total + page.height + page.gapAfter, 0);
    expect(slices.reduce((total, slice) => total + slice, 0)).toBe(height);
    expect(contextSchema.parse(readProject(copy, copy.pages[0], new Set())).webtoon).toBe(true);
    comic.pages[0].layers[0].name = "Modification";
    expect(sampleEpisode(story)).toEqual(copy);
  });

  test(story.title + " recadre les six illustrations sans montrer la case voisine", async () => {
    const source = Bun.file(new URL("../../../../public" + story.art, import.meta.url));
    expect(await source.exists()).toBe(true);
    sampleEpisode(story).pages.forEach(({ layers }, i) => {
      const image = layers.find((layer) => layer.kind === "image");
      expect(image.source).toBe(story.art);
      const { x, y, width, height } = image.imagePlacement;
      const col = i % 2;
      const row = Math.floor(i / 2);
      expect(x + col * width / 2).toBeLessThan(0);
      expect(y + row * height / 3).toBeLessThan(0);
      expect(x + (col + 1) * width / 2).toBeGreaterThan(image.width);
      expect(y + (row + 1) * height / 3).toBeGreaterThan(image.height);
    });
  });
}
