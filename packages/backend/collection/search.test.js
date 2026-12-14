import { afterEach, beforeEach, expect, jest, test } from "bun:test";
import { api, internal } from "../convex/_generated/api";
import { ensureCreator } from "../convex/comics/shared";
import { setChapterPublished } from "../convex/comics/visibility";
import { createConvexTest } from "../testing/convex";

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  jest.clearAllTimers();
  jest.useRealTimers();
});

async function setup({ title = "Le Dernier Dragon", name = "Camille Lenoir" } = {}) {
  const t = createConvexTest({ "./comicSearch.ts": () => import("../convex/comicSearch") });
  const ids = await t.run(async (ctx) => {
    const ownerId = "author";
    const creatorId = await ctx.db.insert("creators", { userId: ownerId, name });
    const series = { ownerId, description: "", likeCount: 0 };
    await ctx.db.insert("series", { ...series, title: "Dragon en préparation", chapterCount: 0 });
    const seriesId = await ctx.db.insert("series", {
      ...series, creatorId, title, chapterCount: 2, lastPublishedAt: Date.now(),
    });
    const page = await ctx.storage.store(new Blob(["page"]));
    const chapter = (number, title) => ctx.db.insert("publications", {
      creatorId, seriesId, chapter: number, title, pages: [page], description: "", likeCount: 0, commentCount: 0,
    });
    const first = await chapter(1, "Le sommet des cendres");
    const second = await chapter(2, "Les écailles du dragon");
    return { creatorId, seriesId, first, second };
  });
  const backfill = async () => {
    for (const table of ["series", "publications", "creators"]) {
      await t.mutation(internal.comicSearch.backfill, { table });
    }
  };
  await backfill();
  const search = (text) => t.query(api.comicSearch.suggestions, { text });
  const publish = (id, value) => t.run(async (ctx) => setChapterPublished(ctx, await ctx.db.get(id), value));
  return { ...ids, t, backfill, search, publish };
}

test("la recherche ignore les accents et conserve l’orthographe des œuvres et des profils existants", async () => {
  const { t, backfill, search, creatorId, seriesId, second } = await setup({ title: "Néon Rush", name: "Éloïse Cœur" });
  await backfill();
  for (const text of ["neon", "NÉON", "ne\u0301on", "Neon ru"]) {
    expect((await search(text)).series).toEqual([{ _id: seriesId, title: "Néon Rush", creator: "Éloïse Cœur" }]);
  }
  expect((await search("ecailles")).chapters).toMatchObject([{ _id: second, title: "Les écailles du dragon" }]);
  expect((await search("eloise coeur")).creators).toMatchObject([{ _id: creatorId, name: "Éloïse Cœur" }]);
  await t.run((ctx) => ensureCreator(ctx, "author", "André"));
  expect((await search("eloise")).creators).toEqual([]);
  expect((await search("andre")).creators).toMatchObject([{ _id: creatorId, name: "André" }]);
});

test("les suggestions distinguent les titres, le chapitre dans sa série et le nom du créateur", async () => {
  const { search, creatorId, seriesId, second } = await setup();
  expect(await search("   dRaG  ")).toEqual({
    series: [{ _id: seriesId, title: "Le Dernier Dragon", creator: "Camille Lenoir" }],
    chapters: [{ _id: second, title: "Les écailles du dragon", series: "Le Dernier Dragon", chapter: 2 }],
    creators: [],
  });
  expect((await search("Le dern")).chapters).toEqual([]);
  expect((await search("ÉCAIL")).chapters.map((item) => item._id)).toEqual([second]);
  expect((await search("leno")).creators).toEqual([{ _id: creatorId, name: "Camille Lenoir", chapter: "Les écailles du dragon" }]);
  expect(await search(" ... ")).toEqual({ series: [], chapters: [], creators: [] });
});

test("la recherche suit le retrait et la remise en ligne des chapitres", async () => {
  const { search, publish, first, second } = await setup();
  await publish(second, false);
  expect((await search("dragon")).chapters).toEqual([]);
  expect((await search("camille")).creators[0].chapter).toBe("Le sommet des cendres");
  await publish(first, false);
  expect((await search("dragon")).series).toEqual([]);
  expect((await search("camille")).creators).toEqual([]);
  await publish(second, true);
  expect((await search("dragon")).series).toHaveLength(1);
  expect((await search("camille")).creators).toHaveLength(1);
});
