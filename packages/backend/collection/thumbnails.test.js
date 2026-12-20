import { seedFile, publicUrl, testBlob } from "../testing/objects";
import { afterEach, beforeEach, expect, jest, test } from "bun:test";
import sharp from "sharp";
import { api, internal } from "../convex/_generated/api";
import { saveThumbnail } from "../convex/comics/thumbnails";
import { thumbnailBytes } from "../convex/comics/thumbnailWorker";
import { setChapterPublished } from "../convex/comics/visibility";
import { createConvexTest } from "../testing/convex";

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

async function setup() {
  const t = createConvexTest({
    "./comics/publishing.ts": () => import("../convex/comics/publishing"),
    "./comics/thumbnails.ts": () => import("../convex/comics/thumbnails"),
    "./comics/thumbnailWorker.ts": () => import("../convex/comics/thumbnailWorker"),
    "./comicPublications.ts": () => import("../convex/comicPublications"),
    "./comicSearch.ts": () => import("../convex/comicSearch"),
    "./comicSeries.ts": () => import("../convex/comicSeries"),
  });
  const page = await sharp({ create: { width: 1000, height: 1400, channels: 3, background: "orange" } }).jpeg().toBuffer();
  async function publish(title, seriesId) {
    const ownerId = "artist";
    const { projectId, source } = await t.run(async (ctx) => {
      const source = await seedFile(ctx, new Blob([page], { type: "image/jpeg" }));
      const projectId = await ctx.db.insert("comicProjects", {
        ownerId, title, draftKey: title, pageCount: 1, original: source, revision: 1, updatedAt: 0,
      });
      return { projectId, source };
    });
    const { publicationId } = await t.mutation(internal.comics.publishing.publish, {
      ownerId, name: "Camille", projectId, revision: 1, description: "", seriesTitle: "Dragon", seriesId, pages: [source],
    });
    return t.run((ctx) => ctx.db.get(publicationId));
  }
  const first = await publish("Dragon rouge");
  const search = () => t.query(api.comicSearch.suggestions, { text: "dragon" });
  const get = (id) => t.run((ctx) => ctx.db.get(id));
  const url = (id) => t.run((ctx) => publicUrl(ctx, id));
  const generate = (target) => t.run(async (ctx) => {
    const bytes = await thumbnailBytes(await testBlob(ctx, target.source));
    const file = await seedFile(ctx, new Blob([bytes], { type: "image/webp" }));
    const saved = await saveThumbnail(ctx, { ...target, file });
    if (!saved) await ctx.db.delete(file);
    return saved;
  });
  return { t, first, get, url, publish, search, generate };
}

test("la publication prépare un seul WebP pour la série et son chapitre, pour le catalogue et la recherche", async () => {
  const { t, first, get, url, search, generate } = await setup();
  const original = await url(first.pages[0]);
  expect((await search()).series[0].cover).toBe(original);
  const jobs = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
  const job = jobs.find((entry) => entry.name === "comics/thumbnailWorker:generate");
  expect(await generate(job.args[0])).toBe(true);
  expect(await generate(job.args[0])).toBe(false);
  const thumbnail = (await get(first._id)).searchThumbnail;
  expect((await get(first.seriesId)).searchThumbnail).toBe(thumbnail);
  const bytes = await t.run(async (ctx) => (await testBlob(ctx, thumbnail)).arrayBuffer());
  expect(await sharp(bytes).metadata()).toMatchObject({ format: "webp", width: 160, height: 224 });
  const small = await url(thumbnail);
  expect(small).not.toBe(original);
  const result = await search();
  expect(result.series[0].cover).toBe(small);
  expect(result.chapters[0].cover).toBe(small);
  expect((await t.query(api.comicSeries.get, { seriesId: first.seriesId })).cover).toBe(original);
  const paginationOpts = { cursor: null, numItems: 12 };
  for (const [query, args] of [
    [api.comicSeries.list, {}], [api.comicSeries.list, { sort: "vues" }],
    [api.comicSeries.chapters, { seriesId: first.seriesId }],
    [api.comicPublications.latestBySeries, {}],
  ]) {
    const { page } = await t.query(query, { ...args, paginationOpts });
    expect(page[0]).toMatchObject({ cover: small, featureCover: original });
  }
});

test("la reprise est idempotente et la miniature suit la visibilité du chapitre", async () => {
  const { t, first, get, url, publish, search, generate } = await setup();
  const second = await publish("Dragon bleu", first.seriesId);
  const preview = await Bun.file(new URL("./images/neon-rush-2-apercu.webp", import.meta.url)).arrayBuffer();
  await t.run(async (ctx) => {
    const cover = await seedFile(ctx, new Blob([preview], { type: "image/webp" }));
    await ctx.db.patch(second._id, { cover });
  });
  expect(await generate({ id: second._id, source: second.pages[0] })).toBe(false);
  const batch = await t.query(internal.comics.thumbnails.missing, { table: "publications", cursor: null });
  expect(batch.targets).toHaveLength(2);
  for (const target of batch.targets) expect(await generate(target)).toBe(true);
  const { backfill } = internal.comics.thumbnailWorker;
  expect(await t.action(backfill, { table: "series" })).toEqual({ created: 0, failed: 0, hasMore: false });
  expect((await t.action(backfill, {})).created).toBe(0);
  const firstUrl = await url((await get(first._id)).searchThumbnail);
  const secondUrl = await url((await get(second._id)).searchThumbnail);
  expect((await search()).series[0].cover).toBe(firstUrl);
  await t.run((ctx) => setChapterPublished(ctx, first, false));
  const result = await search();
  expect(result.series[0].cover).toBe(secondUrl);
  expect(result.chapters.map(({ cover }) => cover)).toEqual([secondUrl]);
});
