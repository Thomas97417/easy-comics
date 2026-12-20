import { seedFile, publicUrl } from "../testing/objects";
import { afterEach, beforeEach, expect, jest, mock, spyOn, test } from "bun:test";
import { api, internal } from "../convex/_generated/api";
import { authComponent } from "../convex/auth";
import { ensureCreator } from "../convex/comics/shared";
import { setChapterPublished } from "../convex/comics/visibility";
import { r2 } from "../convex/r2";
import { createConvexTest } from "../testing/convex";

beforeEach(() => jest.useFakeTimers());
afterEach(() => {
  mock.restore();
  jest.clearAllTimers();
  jest.useRealTimers();
});

async function setup({ title = "Le Dernier Dragon", name = "Camille Lenoir" } = {}) {
  const t = createConvexTest({ "./comicSearch.ts": () => import("../convex/comicSearch") });
  const ids = await t.run(async (ctx) => {
    const ownerId = "author";
    const creatorId = await ctx.db.insert("creators", { userId: ownerId, name });
    const series = { ownerId, description: "", likeCount: 0 };
    const page = await seedFile(ctx, new Blob(["page"]));
    const cover = await seedFile(ctx, new Blob(["couverture"]));
    await ctx.db.insert("series", { ...series, title: "Dragon en préparation", chapterCount: 0 });
    const seriesId = await ctx.db.insert("series", {
      ...series, creatorId, title, cover, chapterCount: 2, lastPublishedAt: Date.now(),
    });
    const chapter = (number, title, cover) => ctx.db.insert("publications", {
      creatorId, seriesId, chapter: number, title, cover, pages: [page], description: "", likeCount: 0, commentCount: 0,
    });
    const first = await chapter(1, "Le sommet des cendres");
    const second = await chapter(2, "Les écailles du dragon", cover);
    return {
      creatorId, seriesId, first, second,
      coverUrl: await publicUrl(ctx, cover), pageUrl: await publicUrl(ctx, page),
    };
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
  const { t, backfill, search, creatorId, seriesId, second, coverUrl } = await setup({ title: "Néon Rush", name: "Éloïse Cœur" });
  await backfill();
  for (const text of ["neon", "NÉON", "ne\u0301on", "Neon ru"]) {
    expect((await search(text)).series).toEqual([{ _id: seriesId, title: "Néon Rush", creator: "Éloïse Cœur", cover: coverUrl }]);
  }
  expect((await search("ecailles")).chapters).toMatchObject([{ _id: second, title: "Les écailles du dragon" }]);
  expect((await search("eloise coeur")).creators).toMatchObject([{ _id: creatorId, name: "Éloïse Cœur" }]);
  await t.run((ctx) => ensureCreator(ctx, "author", "André"));
  expect((await search("eloise")).creators).toEqual([]);
  expect((await search("andre")).creators).toMatchObject([{ _id: creatorId, name: "André" }]);
});

test("les suggestions distinguent les titres, le chapitre dans sa série et le nom du créateur", async () => {
  const { search, creatorId, seriesId, second, coverUrl, pageUrl } = await setup();
  expect(await search("   dRaG  ")).toEqual({
    series: [{ _id: seriesId, title: "Le Dernier Dragon", creator: "Camille Lenoir", cover: coverUrl }],
    chapters: [{ _id: second, title: "Les écailles du dragon", series: "Le Dernier Dragon", chapter: 2, cover: coverUrl }],
    creators: [],
  });
  expect((await search("sommet")).chapters[0].cover).toBe(pageUrl);
  expect((await search("Le dern")).chapters).toEqual([]);
  expect((await search("ÉCAIL")).chapters.map((item) => item._id)).toEqual([second]);
  expect((await search("leno")).creators).toEqual([
    { _id: creatorId, name: "Camille Lenoir", chapter: "Les écailles du dragon", avatar: null },
  ]);
  expect(await search(" ... ")).toEqual({ series: [], chapters: [], creators: [] });
});

test("la recherche suit le retrait et la remise en ligne des chapitres", async () => {
  const { search, publish, first, second, coverUrl, pageUrl } = await setup();
  await publish(second, false);
  expect((await search("dragon")).chapters).toEqual([]);
  expect((await search("dragon")).series[0].cover).toBe(pageUrl);
  expect((await search("camille")).creators[0].chapter).toBe("Le sommet des cendres");
  await publish(first, false);
  expect((await search("dragon")).series).toEqual([]);
  expect((await search("camille")).creators).toEqual([]);
  await publish(second, true);
  expect((await search("dragon")).series[0].cover).toBe(coverUrl);
  expect((await search("camille")).creators).toHaveLength(1);
});

test("les profils et séries privés ne prennent aucune place parmi les suggestions", async () => {
  const t = createConvexTest({ "./comicSearch.ts": () => import("../convex/comicSearch") });
  await t.run(async (ctx) => {
    // Davantage de résultats masqués que de candidats retenus par la recherche.
    for (let i = 0; i <= 16; i++) {
      const ownerId = `artist-${i}`;
      const name = `Plume ${i}`;
      const creatorId = await ctx.db.insert("creators", { userId: ownerId, name, searchAvatar: null });
      const seriesId = await ctx.db.insert("series", {
        ownerId, creatorId, title: name, description: "", chapterCount: 1, likeCount: 0,
        lastPublishedAt: Date.now(),
      });
      await ctx.db.insert("publications", {
        seriesId, creatorId, title: "Envol", searchText: "envol", chapter: 1,
        isPrivate: i < 16 ? true : undefined, pages: [], description: "", likeCount: 0, commentCount: 0,
      });
    }
  });
  await t.mutation(internal.comicSearch.backfill, { skipPublications: true });
  const next = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").unique());
  expect(next.args).toEqual([{ table: "creators" }]);
  await t.mutation(internal.comicSearch.backfill, next.args[0]);
  const results = await t.query(api.comicSearch.suggestions, { text: "plume" });
  expect(results.series.map((series) => series.title)).toEqual(["Plume 16"]);
  expect(results.creators.map((creator) => creator.name)).toEqual(["Plume 16"]);
});

test("les profils affichent la photo distante ou l’avatar stocké par le créateur", async () => {
  const { search } = await setup();
  const user = spyOn(authComponent, "getAnyUserById");
  const metadata = spyOn(r2, "getMetadata").mockResolvedValue({ url: "https://example.org/avatar" });
  const avatar = async () => (await search("camille")).creators[0].avatar;

  user.mockResolvedValue({ image: "https://example.org/photo" });
  expect(await avatar()).toBe("https://example.org/photo");
  user.mockResolvedValue({ image: "avatars/other/photo" });
  expect(await avatar()).toBeNull();
  expect(metadata).not.toHaveBeenCalled();
  user.mockResolvedValue({ image: "avatars/author/photo" });
  expect(await avatar()).toBe("https://example.org/avatar");
  metadata.mockRejectedValue(new Error("Stockage indisponible"));
  expect(await avatar()).toBeNull();
});
