import { workerWithImages, seedFile, publicUrl, testBlob } from "../testing/objects";
import { afterEach, beforeEach, expect, jest, mock, spyOn, test } from "bun:test";
import sharp from "sharp";
import { api, internal } from "../convex/_generated/api";
import { setChapterPublished } from "../convex/comics/visibility";
import { createConvexTest } from "../testing/convex";

const paginationOpts = { cursor: null, numItems: 12 };
// Seule la liaison Images est simulée. La signature, le Worker et les écritures R2
// passent par le même parcours que lors d’une publication.
const pixels = async stream => sharp(Buffer.from(await new Response(stream).arrayBuffer()));
const send = workerWithImages({
  info: async stream => (await pixels(stream)).metadata(),
  input(stream) {
    return {
      transform({ width, height, fit }) {
        expect(fit).toBe("scale-down");
        return {
          async output({ format, quality }) {
            expect(format).toBe("image/webp");
            const image = await pixels(stream);
            const bytes = await image.resize(width, height, { fit: "inside", withoutEnlargement: true })
              .webp({ quality }).toBuffer();
            return { image: () => new Blob([bytes]).stream() };
          },
        };
      },
    };
  },
});

beforeEach(() => {
  jest.useFakeTimers();
  spyOn(globalThis, "fetch").mockImplementation(send);
});
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
  mock.restore();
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
  const generate = (target) => t.action(internal.comics.thumbnailWorker.generate, target);
  const metadata = async (id) => {
    const bytes = await t.run(async (ctx) => (await testBlob(ctx, id)).arrayBuffer());
    return sharp(bytes).metadata();
  };
  return { t, first, get, url, publish, search, generate, metadata };
}

test("la série et son chapitre partagent une grande miniature de carte et une petite pour la recherche", async () => {
  const { t, first, get, url, search, generate, metadata } = await setup();
  const original = await url(first.pages[0]);
  expect((await search()).series[0].cover).toBe(original);
  const jobs = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
  const job = jobs.find((entry) => entry.name === "comics/thumbnailWorker:generate");
  expect(await generate(job.args[0])).toBe(true);
  expect(await generate(job.args[0])).toBe(false);
  expect(fetch).toHaveBeenCalledTimes(1);
  const [urlSent, options] = fetch.mock.calls[0];
  expect(options.method).toBe("POST");
  expect(options.body).toBeUndefined();
  const signed = new URL(urlSent);
  for (const size of ["card", "search"]) {
    expect(signed.searchParams.get(size)).toStartWith("thumbnails/catalog/");
  }
  signed.searchParams.delete("search");
  expect((await send(signed, options)).status).toBe(403);
  expect((await send(urlSent, options)).status).toBe(409);
  const { searchThumbnail, cardThumbnail } = await get(first._id);
  expect(await get(first.seriesId)).toMatchObject({ searchThumbnail, cardThumbnail });
  expect(await metadata(searchThumbnail)).toMatchObject({ format: "webp", width: 160, height: 224 });
  expect(await metadata(cardThumbnail)).toMatchObject({ format: "webp", width: 720, height: 1008 });
  const small = await url(searchThumbnail);
  const card = await url(cardThumbnail);
  expect(small).not.toBe(original);
  const result = await search();
  expect(result.series[0].cover).toBe(small);
  expect(result.chapters[0].cover).toBe(small);
  expect((await t.query(api.comicSeries.get, { seriesId: first.seriesId })).cover).toBe(original);
  for (const [query, args] of [
    [api.comicSeries.list, {}], [api.comicSeries.list, { sort: "vues" }],
    [api.comicSeries.chapters, { seriesId: first.seriesId }],
    [api.comicPublications.latestBySeries, {}],
  ]) {
    const { page } = await t.query(query, { ...args, paginationOpts });
    expect(page[0]).toMatchObject({ cover: card, featureCover: original });
  }
});

test("les anciennes cartes utilisent l’original jusqu’à la génération du seul format manquant", async () => {
  const { t, first, get, url, generate } = await setup();
  const source = first.pages[0];
  await generate({ id: first._id, source });
  const { searchThumbnail } = await get(first._id);
  await t.run(async (ctx) => {
    await ctx.db.patch(first._id, { cardThumbnail: undefined });
    await ctx.db.patch(first.seriesId, { cardThumbnail: undefined });
  });
  const latest = async () => (await t.query(api.comicPublications.latestBySeries, { paginationOpts })).page[0];
  expect((await latest()).cover).toBe(await url(source));
  const batch = await t.query(internal.comics.thumbnails.missing, { table: "publications", cursor: null });
  expect(batch.targets).toEqual([{ id: first._id, source, sizes: ["card"] }]);
  expect((await t.action(internal.comics.thumbnailWorker.backfill, {})).created).toBe(1);
  const params = new URL(fetch.mock.calls.at(-1)[0]).searchParams;
  expect(params.has("card")).toBe(true);
  expect(params.has("search")).toBe(false);
  const { cardThumbnail } = await get(first._id);
  expect((await latest()).cover).toBe(await url(cardThumbnail));
  expect((await get(first._id)).searchThumbnail).toBe(searchThumbnail);
  expect(await get(first.seriesId)).toMatchObject({ searchThumbnail, cardThumbnail });
});

test("la reprise est idempotente et la miniature suit la visibilité du chapitre", async () => {
  const { t, first, get, url, publish, search, generate, metadata } = await setup();
  const second = await publish("Dragon bleu", first.seriesId);
  const preview = await Bun.file(new URL("./images/neon-rush-2-apercu.webp", import.meta.url)).arrayBuffer();
  await t.run(async (ctx) => {
    const cover = await seedFile(ctx, new Blob([preview], { type: "image/webp" }));
    await ctx.db.patch(second._id, { cover });
  });
  expect(await generate({ id: second._id, source: second.pages[0] })).toBe(false);
  const { backfill } = internal.comics.thumbnailWorker;
  expect((await t.action(backfill, {})).created).toBe(2);
  expect(await t.action(backfill, { table: "series" })).toEqual({ created: 0, failed: 0, hasMore: false });
  expect((await t.action(backfill, {})).created).toBe(0);
  const firstUrl = await url((await get(first._id)).searchThumbnail);
  const secondUrl = await url((await get(second._id)).searchThumbnail);
  expect((await search()).series[0].cover).toBe(firstUrl);
  await t.run((ctx) => setChapterPublished(ctx, first, false));
  const result = await search();
  expect(result.series[0].cover).toBe(secondUrl);
  expect(result.chapters.map(({ cover }) => cover)).toEqual([secondUrl]);
  const { cardThumbnail, cover } = await get(second._id);
  expect(await metadata(cardThumbnail)).toMatchObject({ width: 660, height: 283 });
  const { page } = await t.query(api.comicSeries.list, { paginationOpts });
  expect(page[0]).toMatchObject({ cover: await url(cardThumbnail), featureCover: await url(cover) });
});

test("le Worker lit la source temporaire en attendant son classement dans R2", async () => {
  const { t, get, first, generate, metadata } = await setup();
  const source = first.pages[0];
  const file = await get(source);
  const destination = "publications/story/" + crypto.randomUUID();
  await t.run(ctx => ctx.db.patch(source, { destination }));
  expect(await generate({ id: first._id, source })).toBe(true);
  const url = new URL(fetch.mock.calls[0][0]);
  expect(url.pathname).toBe("/" + destination);
  expect(url.searchParams.get("from")).toBe(file.key);
  expect(await metadata((await get(first._id)).cardThumbnail)).toMatchObject({ format: "webp" });
});

test("une couverture remplacée pendant le traitement ne reçoit aucune miniature obsolète", async () => {
  const { t, get, first, generate } = await setup();
  fetch.mockImplementationOnce(async (url, options) => {
    const result = await send(url, options);
    await t.run(async ctx => {
      const cover = await seedFile(ctx, new Blob(["autre"]));
      await ctx.db.patch(first._id, { cover });
    });
    return result;
  });
  expect(await generate({ id: first._id, source: first.pages[0] })).toBe(false);
  expect((await get(first._id)).cardThumbnail).toBeUndefined();
  expect((await get(first.seriesId)).searchThumbnail).toBeUndefined();
  const jobs = await t.run(ctx => ctx.db.system.query("_scheduled_functions").collect());
  expect(jobs.filter(job => job.name === "files/storage:erase")).toHaveLength(2);
});

test("une réponse incomplète ne crée pas de références et permet de relancer le traitement", async () => {
  const { t, get, first, generate } = await setup();
  const target = { id: first._id, source: first.pages[0] };
  fetch.mockImplementationOnce(async (url, options) => {
    const { card } = await (await send(url, options)).json();
    return Response.json({ card }, { status: 201 });
  });
  await expect(generate(target)).rejects.toThrow();
  expect((await get(first._id)).cardThumbnail).toBeUndefined();
  const jobs = await t.run(ctx => ctx.db.system.query("_scheduled_functions").collect());
  expect(jobs.filter(job => job.name === "files/storage:erase")).toHaveLength(2);
  expect(await generate(target)).toBe(true);
});
